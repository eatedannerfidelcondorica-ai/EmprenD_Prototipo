"""Pruebas de caja blanca de EmprenD.

Se cubren los caminos independientes de dos funciones clave:

  F1  apps.prediccion.ml.calcular_cantidad_sugerida   V(G) = 4  -> CB-01 .. CB-04
  F2  apps.ventas.services.ServicioVentas.registrar_venta   V(G) = 6  -> CB-05 .. CB-10

Ejecutar desde la raíz del proyecto:
    python -m pytest tests/unitarias -v --cov=apps.prediccion.ml --cov=apps.ventas.services --cov-branch
"""
from decimal import Decimal

import pytest

from apps.cuentas.models import Negocio, Usuario
from apps.inventario.models import MovimientoInventario, Producto, StockInsuficiente
from apps.prediccion.ml import calcular_cantidad_sugerida
from apps.prediccion.models import Alerta
from apps.ventas.models import DetalleVenta, Venta
from apps.ventas.services import ServicioVentas

pytestmark = pytest.mark.caja_blanca


# ------------------------------------------------------------------ datos de prueba
@pytest.fixture
def emprendedor(db):
    u = Usuario.objects.create_user(email="cb@prueba.bo", password="Prueba2026!", nombre="Caja Blanca",
                                    rol=Usuario.Rol.EMPRENDEDOR)
    n = Negocio.objects.create(propietario=u, nombre="Tienda CB", rubro=Negocio.Rubro.REGALOS)
    return u, n


def nuevo_producto(negocio, codigo, stock, minimo, precio="25.00"):
    return Producto.objects.create(negocio=negocio, codigo=codigo, nombre=f"Producto {codigo}",
                                   precio_venta=Decimal(precio), stock_actual=stock, stock_minimo=minimo)


# ================================================================== F1: calcular_cantidad_sugerida
class TestCantidadSugerida:
    """Nodos: 1 inicio, 2 ¿prediccion is None?, 3 return 0, 4 sugerida = p+s-stock,
    5 ¿sugerida <= 0?, 6 return 0, 7 ¿unidad_compra > 1?, 8 return redondeo a paquete,
    9 return ceil(sugerida), 10 fin."""

    def test_CB01_sin_prediccion_devuelve_cero(self):
        # Camino 1: 1-2-3-10
        assert calcular_cantidad_sugerida(None, 5, 10) == 0

    def test_CB02_stock_cubre_la_demanda(self):
        # Camino 2: 1-2-4-5-6-10   (8 + 2 - 15 = -5  ->  no se compra)
        assert calcular_cantidad_sugerida(8, 2, 15) == 0

    def test_CB02b_valor_limite_sugerida_igual_a_cero(self):
        # Mismo camino 2, valor límite: 8 + 2 - 10 = 0
        assert calcular_cantidad_sugerida(8, 2, 10) == 0

    def test_CB03_redondea_al_paquete_del_proveedor(self):
        # Camino 3: 1-2-4-5-7-8-10   (20 + 4 - 6 = 18 -> paquetes de 12 -> 24)
        assert calcular_cantidad_sugerida(20, 4, 6, unidad_compra=12) == 24

    def test_CB04_compra_por_unidad_redondea_hacia_arriba(self):
        # Camino 4: 1-2-4-5-7-9-10   (10.2 + 3 - 5 = 8.2 -> 9)
        assert calcular_cantidad_sugerida(10.2, 3, 5) == 9


# ================================================================== F2: registrar_venta
@pytest.mark.django_db
class TestRegistrarVenta:
    """Nodos: 1 inicio, 2 ¿items vacío?, 3 raise ValueError, 4 crear venta, 5 ¿quedan items? (for),
    6 obtener producto y cantidad, 7 ¿cantidad <= 0?, 8 raise ValueError, 9 ¿cantidad > stock?,
    10 raise StockInsuficiente, 11 detalle + descontar stock + movimiento, 12 ¿necesita reposición?,
    13 crear alerta, 14 calcular total y return, 15 fin."""

    def test_CB05_venta_sin_productos(self, emprendedor):
        # Camino 1: 1-2-3-15
        u, n = emprendedor
        with pytest.raises(ValueError, match="no tiene productos"):
            ServicioVentas.registrar_venta(n, u, [])
        assert Venta.objects.count() == 0

    def test_CB06_cantidad_cero_es_rechazada(self, emprendedor):
        # Camino 2: 1-2-4-5-6-7-8-15
        u, n = emprendedor
        p = nuevo_producto(n, "P001", stock=10, minimo=3)
        with pytest.raises(ValueError, match="mayor a cero"):
            ServicioVentas.registrar_venta(n, u, [{"producto_id": p.pk, "cantidad": 0}])
        p.refresh_from_db()
        assert p.stock_actual == 10            # la transacción se revierte
        assert Venta.objects.count() == 0

    def test_CB07_cantidad_mayor_al_stock(self, emprendedor):
        # Camino 3: 1-2-4-5-6-7-9-10-15
        u, n = emprendedor
        p = nuevo_producto(n, "P001", stock=4, minimo=1)
        with pytest.raises(StockInsuficiente):
            ServicioVentas.registrar_venta(n, u, [{"producto_id": p.pk, "cantidad": 5}])
        p.refresh_from_db()
        assert p.stock_actual == 4

    def test_CB08_venta_valida_sin_alerta(self, emprendedor):
        # Camino 4: 1-2-4-5-6-7-9-11-12-5-14-15
        u, n = emprendedor
        p = nuevo_producto(n, "P001", stock=10, minimo=3, precio="25.00")
        venta = ServicioVentas.registrar_venta(n, u, [{"producto_id": p.pk, "cantidad": 2}])
        p.refresh_from_db()
        assert p.stock_actual == 8
        assert venta.total == Decimal("50.00")
        assert MovimientoInventario.objects.filter(producto=p, cantidad=-2).exists()
        assert Alerta.objects.filter(producto=p).count() == 0

    def test_CB09_venta_que_deja_stock_en_minimo_genera_alerta(self, emprendedor):
        # Camino 5: 1-2-4-5-6-7-9-11-12-13-5-14-15  (valor límite: stock final = mínimo)
        u, n = emprendedor
        p = nuevo_producto(n, "P001", stock=5, minimo=3)
        ServicioVentas.registrar_venta(n, u, [{"producto_id": p.pk, "cantidad": 2}])
        p.refresh_from_db()
        assert p.stock_actual == 3
        assert Alerta.objects.filter(producto=p).exists()

    def test_CB10_venta_con_varios_productos(self, emprendedor):
        # Camino 6: el bucle se repite (5-6-7-9-11-12-5-6-7-9-11-12-13-5-14)
        u, n = emprendedor
        p1 = nuevo_producto(n, "P001", stock=20, minimo=2, precio="10.00")
        p2 = nuevo_producto(n, "P002", stock=3, minimo=2, precio="40.00")
        venta = ServicioVentas.registrar_venta(n, u, [{"producto_id": p1.pk, "cantidad": 3},
                                                      {"producto_id": p2.pk, "cantidad": 1}])
        assert DetalleVenta.objects.filter(venta=venta).count() == 2
        assert venta.total == Decimal("70.00")
        assert Alerta.objects.filter(producto=p2).exists()
        assert not Alerta.objects.filter(producto=p1).exists()


# ================================================================== regresión del defecto CP09
@pytest.mark.django_db
class TestRegresionPrecio:
    """El defecto hallado con Selenium (CP09) se fija también con una prueba unitaria del serializador."""

    def contexto(self, emprendedor):
        from types import SimpleNamespace
        return {"request": SimpleNamespace(user=emprendedor[0])}

    @pytest.mark.parametrize("precio,valido", [("-0.10", False), ("0", False), ("0.10", True), ("15.50", True)])
    def test_RG01_valores_limite_del_precio(self, emprendedor, precio, valido):
        from apps.inventario.serializers import ProductoCrearSerializer
        s = ProductoCrearSerializer(data={"nombre": "Prueba", "precio_venta": precio}, context=self.contexto(emprendedor))
        assert s.is_valid() is valido, s.errors
