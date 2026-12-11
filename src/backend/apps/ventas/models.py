from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.cuentas.models import Negocio
from apps.inventario.models import Producto


class Venta(models.Model):
    class Metodo(models.TextChoices):
        EFECTIVO = "EFECTIVO", "Efectivo"
        QR = "QR", "Pago QR"
        TARJETA = "TARJETA", "Tarjeta"

    class Canal(models.TextChoices):
        TIENDA = "TIENDA", "Tienda física"
        EN_LINEA = "EN_LINEA", "Tienda en línea"

    negocio = models.ForeignKey(Negocio, on_delete=models.CASCADE, related_name="ventas")
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    fecha_hora = models.DateTimeField()
    total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    metodo_pago = models.CharField(max_length=10, choices=Metodo.choices, default=Metodo.EFECTIVO)
    canal = models.CharField(max_length=10, choices=Canal.choices, default=Canal.TIENDA)
    anulada = models.BooleanField(default=False)
    motivo_anulacion = models.CharField(max_length=200, blank=True)
    # identificador generado en el celular: evita duplicar ventas registradas sin conexión
    id_cliente = models.UUIDField(null=True, blank=True, unique=True)
    registrada_sin_conexion = models.BooleanField(default=False)

    class Meta:
        db_table = "venta"
        ordering = ["-fecha_hora"]
        indexes = [models.Index(fields=["negocio", "fecha_hora"], name="venta_negocio_fecha_idx")]
        constraints = [models.CheckConstraint(condition=Q(total__gte=0), name="venta_total_no_negativo")]

    def calcular_total(self):
        self.total = sum((d.subtotal for d in self.detalles.all()), Decimal("0"))
        self.save(update_fields=["total"])
        return self.total


class DetalleVenta(models.Model):
    venta = models.ForeignKey(Venta, on_delete=models.CASCADE, related_name="detalles")
    producto = models.ForeignKey(Producto, on_delete=models.PROTECT, related_name="detalles_venta")
    cantidad = models.PositiveIntegerField()
    precio_unitario = models.DecimalField(max_digits=10, decimal_places=2)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        db_table = "detalle_venta"
        constraints = [models.CheckConstraint(condition=Q(cantidad__gt=0), name="detalle_venta_cantidad_positiva")]


class Pedido(models.Model):
    class Estado(models.TextChoices):
        PENDIENTE = "PENDIENTE", "Pendiente"
        CONFIRMADO = "CONFIRMADO", "Confirmado"
        EN_CAMINO = "EN_CAMINO", "En camino"
        ENTREGADO = "ENTREGADO", "Entregado"
        CANCELADO = "CANCELADO", "Cancelado"

    class Entrega(models.TextChoices):
        RECOJO = "RECOJO", "Recojo en tienda"
        DELIVERY = "DELIVERY", "Envío a domicilio"

    comprador = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="pedidos")
    negocio = models.ForeignKey(Negocio, on_delete=models.CASCADE, related_name="pedidos")
    fecha = models.DateTimeField(auto_now_add=True)
    estado = models.CharField(max_length=12, choices=Estado.choices, default=Estado.PENDIENTE)
    tipo_entrega = models.CharField(max_length=10, choices=Entrega.choices, default=Entrega.RECOJO)
    direccion_entrega = models.CharField(max_length=200, blank=True)
    metodo_pago = models.CharField(max_length=10, choices=Venta.Metodo.choices, default=Venta.Metodo.EFECTIVO)
    telefono_contacto = models.CharField(max_length=20, blank=True)
    nota = models.CharField(max_length=300, blank=True)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    venta = models.OneToOneField(Venta, on_delete=models.SET_NULL, null=True, blank=True, related_name="pedido")

    class Meta:
        db_table = "pedido"
        ordering = ["-fecha"]


class DetallePedido(models.Model):
    pedido = models.ForeignKey(Pedido, on_delete=models.CASCADE, related_name="detalles")
    producto = models.ForeignKey(Producto, on_delete=models.PROTECT)
    cantidad = models.PositiveIntegerField()
    precio_unitario = models.DecimalField(max_digits=10, decimal_places=2)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        db_table = "detalle_pedido"
        constraints = [models.CheckConstraint(condition=Q(cantidad__gt=0), name="detalle_pedido_cantidad_positiva")]


class Transaccion(models.Model):
    """Ingresos y egresos que no son ventas (compras a proveedores, alquiler, servicios)."""

    class Tipo(models.TextChoices):
        INGRESO = "INGRESO", "Ingreso"
        EGRESO = "EGRESO", "Egreso"

    negocio = models.ForeignKey(Negocio, on_delete=models.CASCADE, related_name="transacciones")
    tipo = models.CharField(max_length=8, choices=Tipo.choices)
    categoria = models.CharField(max_length=60, default="General")
    monto = models.DecimalField(max_digits=12, decimal_places=2)
    descripcion = models.CharField(max_length=200, blank=True)
    fecha = models.DateField()

    class Meta:
        db_table = "transaccion"
        ordering = ["-fecha", "-id"]
        constraints = [models.CheckConstraint(condition=Q(monto__gt=0), name="transaccion_monto_positivo")]
