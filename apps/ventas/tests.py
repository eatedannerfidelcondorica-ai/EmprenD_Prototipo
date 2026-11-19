"""Pruebas automatizadas de EmprenD (unitarias, funcionales de la API y de seguridad).

Cada prueba lleva en su nombre el identificador de las fichas de Ingeniería de Software:
PU-xx (unitaria), CP-xxx (caso funcional), PS-xx (seguridad).
Ejecutar:  python manage.py test apps.ventas -v 2
"""
from datetime import date, timedelta
from decimal import Decimal

import pandas as pd
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.cuentas.models import Negocio, Usuario
from apps.inventario.models import MovimientoInventario, Producto, StockInsuficiente
from apps.prediccion.ml import calcular_cantidad_sugerida, construir_variables, metricas
from apps.prediccion.models import Alerta
from apps.ventas.models import Venta
from apps.ventas.services import ServicioVentas

CLAVE = "Prueba2026!"


def crear_emprendedor(email, nombre_negocio):
    u = Usuario.objects.create_user(email=email, password=CLAVE, nombre="Usuario", rol=Usuario.Rol.EMPRENDEDOR)
    n = Negocio.objects.create(propietario=u, nombre=nombre_negocio, rubro=Negocio.Rubro.REGALOS)
    return u, n


def crear_producto(negocio, codigo="P001", stock=10, minimo=3, precio="25.00"):
    return Producto.objects.create(negocio=negocio, codigo=codigo, nombre=f"Producto {codigo}",
                                   precio_venta=Decimal(precio), stock_actual=stock, stock_minimo=minimo)


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.u1, self.n1 = crear_emprendedor("rosa@prueba.bo", "Osito Feliz")
        self.u2, self.n2 = crear_emprendedor("juan@prueba.bo", "Tienda Juan")
        self.admin = Usuario.objects.create_superuser(email="admin@prueba.bo", password=CLAVE, nombre="Admin")
        self.p1 = crear_producto(self.n1, "P001", stock=10, minimo=3)
        self.p2 = crear_producto(self.n1, "P002", stock=5, minimo=1, precio="40.00")
        self.p_ajeno = crear_producto(self.n2, "J001", stock=8, minimo=2)
        self.api = APIClient()

    def login(self, email="rosa@prueba.bo", clave=CLAVE):
        return self.api.post("/api/v1/auth/token/", {"email": email, "password": clave}, format="json")

    def autenticar(self, email="rosa@prueba.bo"):
        r = self.login(email)
        self.api.credentials(HTTP_AUTHORIZATION="Bearer " + r.data["access"])
        return r


# ------------------------------------------------------------------ unitarias (modelo)
class PruebasUnitarias(Base):
    def test_PU01_actualizar_stock_descuenta(self):
        self.p1.actualizar_stock(-3)
        self.assertEqual(self.p1.stock_actual, 7)

    def test_PU02_actualizar_stock_insuficiente(self):
        with self.assertRaises(StockInsuficiente):
            self.p1.actualizar_stock(-11)
        self.p1.refresh_from_db()
        self.assertEqual(self.p1.stock_actual, 10)

    def test_PU03_necesita_reposicion_en_el_minimo(self):
        self.p1.stock_actual = 3
        self.assertTrue(self.p1.necesita_reposicion())
        self.p1.stock_actual = 4
        self.assertFalse(self.p1.necesita_reposicion())

    def test_PU04_venta_atomica_si_falla_un_producto(self):
        items = [{"producto_id": self.p1.id, "cantidad": 2}, {"producto_id": self.p2.id, "cantidad": 99}]
        with self.assertRaises(StockInsuficiente):
            ServicioVentas.registrar_venta(self.n1, self.u1, items)
        self.p1.refresh_from_db()
        self.assertEqual(self.p1.stock_actual, 10)
        self.assertEqual(Venta.objects.count(), 0)

    def test_PU05_anular_venta_restituye_stock(self):
        v = ServicioVentas.registrar_venta(self.n1, self.u1, [{"producto_id": self.p1.id, "cantidad": 2},
                                                             {"producto_id": self.p2.id, "cantidad": 1}])
        ServicioVentas.anular_venta(v, self.u1, "Error de registro")
        self.p1.refresh_from_db(); self.p2.refresh_from_db()
        self.assertEqual((self.p1.stock_actual, self.p2.stock_actual), (10, 5))
        self.assertTrue(Venta.objects.get(pk=v.pk).anulada)

    def test_PU06_variables_solo_usan_semanas_anteriores(self):
        semanas = [date(2026, 1, 5) + timedelta(weeks=i) for i in range(12)]
        df = pd.DataFrame({"producto_id": 1, "semana": semanas, "cantidad": list(range(1, 13))})
        out = construir_variables(df).reset_index(drop=True)
        fila = out.iloc[9]  # semana 10
        self.assertEqual(fila["lag_1"], 9)
        self.assertEqual(fila["media_4"], (6 + 7 + 8 + 9) / 4)

    def test_PU07_metricas_wape(self):
        m = metricas([10, 10], [8, 12])
        self.assertEqual(m["wape"], 20.0)
        self.assertEqual(m["mae"], 2.0)

    def test_PU08_cantidad_sugerida_caminos_basicos(self):
        self.assertEqual(calcular_cantidad_sugerida(None, 4, 4), 0)       # C1 sin predicción
        self.assertEqual(calcular_cantidad_sugerida(10, 4, 20), 0)        # C2 stock suficiente
        self.assertEqual(calcular_cantidad_sugerida(21, 4, 4, 1), 21)     # C3 sin paquete
        self.assertEqual(calcular_cantidad_sugerida(21, 4, 4, 12), 24)    # C4 redondeo al paquete

    def test_PU09_alerta_por_stock_minimo(self):
        ServicioVentas.registrar_venta(self.n1, self.u1, [{"producto_id": self.p1.id, "cantidad": 7}])
        self.assertTrue(Alerta.objects.filter(producto=self.p1, tipo=Alerta.Tipo.STOCK_MINIMO,
                                              estado=Alerta.Estado.PENDIENTE).exists())


# ------------------------------------------------------------------ funcionales (API)
class PruebasFuncionales(Base):
    def test_CP001_login_correcto(self):
        r = self.login()
        self.assertEqual(r.status_code, 200)
        self.assertIn("access", r.data)

    def test_CP002_login_incorrecto(self):
        r = self.login(clave="incorrecta")
        self.assertEqual(r.status_code, 401)
        self.assertIn("incorrectos", r.data["detalle"])

    def test_CP003_producto_precio_negativo(self):
        self.autenticar()
        r = self.api.post("/api/v1/productos/", {"nombre": "X", "precio_venta": "-1", "stock_minimo": 1}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_CP004_venta_de_dos_productos(self):
        self.autenticar()
        r = self.api.post("/api/v1/ventas/", {"items": [{"producto_id": self.p1.id, "cantidad": 2},
                                                         {"producto_id": self.p2.id, "cantidad": 1}],
                                               "metodo_pago": "EFECTIVO"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Decimal(r.data["total"]), Decimal("90.00"))
        self.p1.refresh_from_db()
        self.assertEqual(self.p1.stock_actual, 8)

    def test_CP005_venta_excede_stock(self):
        self.autenticar()
        r = self.api.post("/api/v1/ventas/", {"items": [{"producto_id": self.p1.id, "cantidad": 11}]}, format="json")
        self.assertEqual(r.status_code, 400)
        self.p1.refresh_from_db()
        self.assertEqual(self.p1.stock_actual, 10)

    def test_CP006_anular_venta(self):
        self.autenticar()
        v = self.api.post("/api/v1/ventas/", {"items": [{"producto_id": self.p1.id, "cantidad": 2}]}, format="json").data
        r = self.api.post(f"/api/v1/ventas/{v['id']}/anular/", {"motivo": "Prueba"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.p1.refresh_from_db()
        self.assertEqual(self.p1.stock_actual, 10)

    def test_CP007_ingreso_de_mercaderia(self):
        self.autenticar()
        r = self.api.post("/api/v1/movimientos/", {"producto": self.p1.id, "tipo": "ENTRADA", "cantidad": 12,
                                                    "motivo": "Compra al proveedor"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.p1.refresh_from_db()
        self.assertEqual(self.p1.stock_actual, 22)
        self.assertTrue(MovimientoInventario.objects.filter(producto=self.p1, tipo="ENTRADA").exists())

    def test_CP008_cantidad_cero_rechazada(self):
        self.autenticar()
        r = self.api.post("/api/v1/ventas/", {"items": [{"producto_id": self.p1.id, "cantidad": 0}]}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_CP012_venta_sin_productos(self):
        self.autenticar()
        r = self.api.post("/api/v1/ventas/", {"items": []}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("Agregue al menos un producto", str(r.data))

    def test_CP009_alerta_visible_en_api(self):
        self.autenticar()
        self.api.post("/api/v1/ventas/", {"items": [{"producto_id": self.p1.id, "cantidad": 7}]}, format="json")
        r = self.api.get("/api/v1/alertas/")
        self.assertEqual(r.status_code, 200)
        datos = r.data["results"] if isinstance(r.data, dict) and "results" in r.data else r.data
        self.assertTrue(any(a.get("tipo") == "STOCK_MINIMO" for a in datos))

    def test_CP010_listar_solo_productos_propios(self):
        self.autenticar()
        r = self.api.get("/api/v1/productos/")
        datos = r.data["results"] if isinstance(r.data, dict) and "results" in r.data else r.data
        ids = {p["id"] for p in datos}
        self.assertIn(self.p1.id, ids)
        self.assertNotIn(self.p_ajeno.id, ids)

    def test_CP011_panel_del_negocio(self):
        self.autenticar()
        r = self.api.get("/api/v1/analitica/panel/")
        self.assertEqual(r.status_code, 200)

    def test_CP013_reporte_excel(self):
        self.autenticar()
        r = self.api.get("/api/v1/reportes/ventas.xlsx")
        self.assertEqual(r.status_code, 200)
        self.assertIn("spreadsheet", r["Content-Type"])


# ------------------------------------------------------------------ seguridad
class PruebasSeguridad(Base):
    def test_PS01_no_ver_venta_de_otro_negocio(self):
        v = ServicioVentas.registrar_venta(self.n2, self.u2, [{"producto_id": self.p_ajeno.id, "cantidad": 1}])
        self.autenticar("rosa@prueba.bo")
        r = self.api.get(f"/api/v1/ventas/{v.pk}/")
        self.assertEqual(r.status_code, 404)

    def test_PS01b_no_vender_producto_ajeno(self):
        self.autenticar("rosa@prueba.bo")
        r = self.api.post("/api/v1/ventas/", {"items": [{"producto_id": self.p_ajeno.id, "cantidad": 1}]}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_PS02_bloqueo_tras_cinco_intentos(self):
        for _ in range(5):
            self.login(clave="mala")
        r = self.login()  # ahora con la clave correcta
        self.assertEqual(r.status_code, 429)

    def test_PS03_sin_token_no_hay_datos(self):
        r = APIClient().get("/api/v1/ventas/")
        self.assertEqual(r.status_code, 401)

    def test_PS04_token_alterado(self):
        token = self.login().data["access"]
        self.api.credentials(HTTP_AUTHORIZATION="Bearer " + token[:-4] + "abcd")
        r = self.api.get("/api/v1/ventas/")
        self.assertEqual(r.status_code, 401)

    def test_PS05_emprendedor_no_entrena_modelos(self):
        self.autenticar()
        r = self.api.post("/api/v1/admin/modelos/entrenar/", {}, format="json")
        self.assertIn(r.status_code, (403, 404))
        r2 = self.api.get("/api/v1/admin/usuarios/")
        self.assertEqual(r2.status_code, 403)

    def test_PS08_contrasena_con_argon2(self):
        self.assertTrue(Usuario.objects.get(email="rosa@prueba.bo").password.startswith("argon2"))

    def test_PS09_api_no_expone_contrasenas(self):
        self.autenticar("admin@prueba.bo")
        r = self.api.get("/api/v1/admin/usuarios/")
        self.assertEqual(r.status_code, 200)
        self.assertNotIn("password", str(r.data).lower())

    def test_PS13_inyeccion_sql_en_busqueda(self):
        self.autenticar()
        r = self.api.get("/api/v1/productos/", {"search": "' OR '1'='1"})
        self.assertEqual(r.status_code, 200)
        datos = r.data["results"] if isinstance(r.data, dict) and "results" in r.data else r.data
        self.assertNotIn(self.p_ajeno.id, {p["id"] for p in datos})
        self.assertEqual(Producto.objects.count(), 3)

    def test_PS15_xss_se_guarda_como_texto(self):
        self.autenticar()
        r = self.api.post("/api/v1/productos/", {"nombre": "<script>alert(1)</script>", "precio_venta": "10",
                                                  "stock_minimo": 1}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Producto.objects.get(pk=r.data["id"]).nombre, "<script>alert(1)</script>")
        self.assertEqual(r["Content-Type"], "application/json")

    def test_PS_cabeceras_de_seguridad(self):
        r = APIClient().get("/api/v1/analitica/publico/")
        self.assertEqual(r["X-Frame-Options"], "DENY")
        self.assertEqual(r["X-Content-Type-Options"], "nosniff")
