"""Pruebas de las mejoras de la versión 1.1 (PM-xx).

Ejecutar:  python manage.py test apps.analitica -v 2
"""
import io
import uuid
import zipfile
from datetime import date, timedelta
from decimal import Decimal

import pyotp
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.analitica.calendario import EVENTOS_ALTENOS
from apps.analitica.mercado import sugerir_precios
from apps.analitica.models import EventoCalendario
from apps.cuentas.models import Negocio, Usuario
from apps.inventario.models import Categoria, Producto
from apps.prediccion import ml
from apps.ventas.models import Venta
from apps.ventas.services import ServicioVentas

CLAVE = "Prueba2026!"


class BaseMejoras(TestCase):
    def setUp(self):
        cache.clear()
        self.dueno = Usuario.objects.create_user(email="rosa@prueba.bo", password=CLAVE, nombre="Rosa", rol=Usuario.Rol.EMPRENDEDOR)
        self.negocio = Negocio.objects.create(propietario=self.dueno, nombre="Osito Feliz", rubro=Negocio.Rubro.REGALOS, telefono="71234567")
        self.cat = Categoria.objects.create(negocio=self.negocio, nombre="Peluches")
        self.p1 = Producto.objects.create(negocio=self.negocio, categoria=self.cat, codigo="7790001", nombre="Oso de peluche grande",
                                          precio_venta=Decimal("100.00"), costo=Decimal("60.00"), stock_actual=20, stock_minimo=3)
        self.api = APIClient()

    def entrar(self, email="rosa@prueba.bo", clave=CLAVE, **extra):
        r = self.api.post("/api/v1/auth/token/", {"email": email, "password": clave, **extra}, format="json")
        if "access" in r.data:
            self.api.credentials(HTTP_AUTHORIZATION="Bearer " + r.data["access"])
        return r


class PruebasEmpleados(BaseMejoras):
    def crear_empleado(self):
        self.entrar()
        r = self.api.post("/api/v1/mi-negocio/empleados/", {"nombre": "Luis", "email": "luis@prueba.bo", "password": "Ayudante2026!"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.api.credentials()
        return r.data["id"]

    def test_PM01_empleado_puede_vender(self):
        self.crear_empleado()
        r = self.entrar("luis@prueba.bo", "Ayudante2026!")
        self.assertEqual(r.data["usuario"]["rol"], "EMPLEADO")
        self.assertEqual(r.data["usuario"]["negocio_id"], self.negocio.id)
        r = self.api.post("/api/v1/ventas/", {"items": [{"producto_id": self.p1.id, "cantidad": 2}]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.p1.refresh_from_db()
        self.assertEqual(self.p1.stock_actual, 18)

    def test_PM02_empleado_no_ve_finanzas_ni_costos_ni_anula(self):
        self.crear_empleado()
        self.entrar("luis@prueba.bo", "Ayudante2026!")
        self.assertEqual(self.api.get("/api/v1/transacciones/").status_code, 403)
        self.assertEqual(self.api.get("/api/v1/analitica/panel/").status_code, 403)
        self.assertEqual(self.api.get("/api/v1/mi-negocio/").status_code, 403)
        prods = self.api.get("/api/v1/productos/", {"sin_paginar": 1}).data
        self.assertNotIn("costo", prods[0])
        r = self.api.post(f"/api/v1/productos/", {"nombre": "X", "precio_venta": "5"}, format="json")
        self.assertEqual(r.status_code, 403)
        v = ServicioVentas.registrar_venta(self.negocio, self.dueno, [{"producto_id": self.p1.id, "cantidad": 1}])
        self.assertEqual(self.api.post(f"/api/v1/ventas/{v.id}/anular/", {"motivo": "x"}, format="json").status_code, 403)

    def test_PM03_empleado_desactivado_no_ingresa(self):
        eid = self.crear_empleado()
        self.entrar()
        self.api.patch(f"/api/v1/mi-negocio/empleados/{eid}/", {"is_active": False}, format="json")
        self.api.credentials()
        self.assertEqual(self.entrar("luis@prueba.bo", "Ayudante2026!").status_code, 401)


class PruebasVentaSinConexion(BaseMejoras):
    def test_PM04_venta_offline_no_se_duplica(self):
        self.entrar()
        uid = str(uuid.uuid4())
        hace = (timezone.now() - timedelta(hours=3)).isoformat()
        datos = {"items": [{"producto_id": self.p1.id, "cantidad": 1}], "id_cliente": uid, "fecha_hora_cliente": hace}
        r1 = self.api.post("/api/v1/ventas/", datos, format="json")
        r2 = self.api.post("/api/v1/ventas/", datos, format="json")
        self.assertEqual(r1.status_code, 201, r1.data)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.data["id"], r2.data["id"])
        self.assertEqual(Venta.objects.filter(id_cliente=uid).count(), 1)
        self.assertTrue(r1.data["registrada_sin_conexion"])
        self.p1.refresh_from_db()
        self.assertEqual(self.p1.stock_actual, 19)


class PruebasReferidosYDatos(BaseMejoras):
    def test_PM05_codigo_de_invitacion_da_mes_gratis(self):
        codigo = self.negocio.codigo_referido
        self.assertTrue(codigo.startswith("EMP-"))
        r = self.api.post("/api/v1/auth/registro/", {"nombre": "Ana", "email": "ana@prueba.bo", "password": "Nueva2026!x",
                                                      "rol": "EMPRENDEDOR", "nombre_negocio": "Regalos Ana", "codigo_referido": codigo.lower()},
                          format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.negocio.refresh_from_db()
        nuevo = Negocio.objects.get(nombre="Regalos Ana")
        self.assertEqual(self.negocio.meses_gratis, 1)
        self.assertEqual(nuevo.meses_gratis, 1)
        self.assertEqual(nuevo.referido_por, self.negocio)

    def test_PM06_codigo_inexistente(self):
        r = self.api.post("/api/v1/auth/registro/", {"nombre": "Ana", "email": "ana@prueba.bo", "password": "Nueva2026!x",
                                                      "rol": "EMPRENDEDOR", "nombre_negocio": "Regalos Ana", "codigo_referido": "EMP-XXXXXX"},
                          format="json")
        self.assertEqual(r.status_code, 400)

    def test_PM07_descargar_mis_datos(self):
        ServicioVentas.registrar_venta(self.negocio, self.dueno, [{"producto_id": self.p1.id, "cantidad": 2}])
        self.entrar()
        r = self.api.get("/api/v1/mi-negocio/exportar/")
        self.assertEqual(r.status_code, 200)
        z = zipfile.ZipFile(io.BytesIO(r.content))
        self.assertIn("ventas.csv", z.namelist())
        self.assertIn("Oso de peluche grande", z.read("productos.csv").decode("utf-8-sig"))


class PruebasDosPasos(BaseMejoras):
    def test_PM08_login_pide_codigo_y_lo_valida(self):
        self.entrar()
        conf = self.api.post if False else self.api.get
        d = conf("/api/v1/auth/2fa/configurar/").data
        self.assertIn("qr", d)
        codigo = pyotp.TOTP(d["secreto"]).now()
        self.assertEqual(self.api.post("/api/v1/auth/2fa/activar/", {"codigo": codigo}, format="json").status_code, 200)
        self.api.credentials()
        r = self.entrar()
        self.assertTrue(r.data.get("requiere_2fa"))
        self.assertNotIn("access", r.data)
        self.assertEqual(self.entrar(codigo="000000").status_code, 401)
        r = self.entrar(codigo=pyotp.TOTP(d["secreto"]).now())
        self.assertIn("access", r.data)


class PruebasInteligencia(BaseMejoras):
    def test_PM09_calendario_alteno_cargado(self):
        nombres = set(EventoCalendario.objects.values_list("nombre", flat=True))
        for e in ("Feria de Alasita", "Gran Poder", "Día de la Madre", "Pago de aguinaldo"):
            self.assertIn(e, nombres)
        self.assertGreaterEqual(EventoCalendario.objects.count(), len({(f, n) for f, n, _ in EVENTOS_ALTENOS}))

    def test_PM10_explicacion_menciona_evento(self):
        objetivo = date(2027, 5, 24)  # semana del Día de la Madre 2027
        ctx = {"ev_nombres": {objetivo: ["Día de la Madre"]}}
        texto = ml.explicar(self.p1, [5] * 8, 9.0, objetivo, ctx)
        self.assertIn("Subirá", texto)
        self.assertIn("Día de la Madre", texto)

    def test_PM11_producto_nuevo_usa_similares(self):
        nuevo = Producto.objects.create(negocio=self.negocio, categoria=self.cat, codigo="N1", nombre="Oso nuevo",
                                        precio_venta=Decimal("100.00"), stock_actual=0)
        similares, grupo = ml.productos_similares(nuevo, {self.p1.id: [4] * 10})
        self.assertEqual(similares, [self.p1])
        self.assertIn("Peluches", grupo)

    def test_PM12_precio_sugerido_baja_si_no_rota(self):
        filas = sugerir_precios(self.negocio)
        f = [x for x in filas if x["producto_id"] == self.p1.id][0]
        self.assertLess(f["precio_sugerido"], f["precio_actual"])
        self.assertGreaterEqual(f["precio_sugerido"], 66)  # nunca por debajo del costo + 10 %

    def test_PM13_comparacion_anonima_sin_grupo(self):
        self.entrar()
        r = self.api.get("/api/v1/analitica/comparacion/")
        self.assertEqual(r.status_code, 200)
        self.assertFalse(r.data["disponible"])

    def test_PM14_comparacion_anonima_con_grupo(self):
        for i in range(3):
            u = Usuario.objects.create_user(email=f"o{i}@prueba.bo", password=CLAVE, nombre="O", rol=Usuario.Rol.EMPRENDEDOR)
            n = Negocio.objects.create(propietario=u, nombre=f"Otro {i}", rubro=Negocio.Rubro.REGALOS)
            p = Producto.objects.create(negocio=n, codigo="A", nombre="Oso", precio_venta=Decimal("50"), stock_actual=50)
            ServicioVentas.registrar_venta(n, u, [{"producto_id": p.id, "cantidad": i + 1}])
        ServicioVentas.registrar_venta(self.negocio, self.dueno, [{"producto_id": self.p1.id, "cantidad": 3}])
        self.entrar()
        r = self.api.get("/api/v1/analitica/comparacion/")
        self.assertTrue(r.data["disponible"])
        self.assertEqual(r.data["n_negocios"], 3)
        self.assertEqual(r.data["posicion_ventas_30d"], 100)
        self.assertNotIn("Otro", str(r.data))   # no revela nombres de otros negocios
