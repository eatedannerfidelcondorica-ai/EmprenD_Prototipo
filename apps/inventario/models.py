from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.cuentas.models import Negocio


class StockInsuficiente(Exception):
    def __init__(self, producto, solicitado=None):
        self.producto = producto
        super().__init__(f"Stock insuficiente de {producto.nombre}: disponible {producto.stock_actual}")


class Categoria(models.Model):
    negocio = models.ForeignKey(Negocio, on_delete=models.CASCADE, related_name="categorias")
    nombre = models.CharField(max_length=60)

    class Meta:
        db_table = "categoria"
        ordering = ["nombre"]
        constraints = [models.UniqueConstraint(fields=["negocio", "nombre"], name="categoria_unica_por_negocio")]

    def __str__(self):
        return self.nombre


class Producto(models.Model):
    negocio = models.ForeignKey(Negocio, on_delete=models.CASCADE, related_name="productos")
    categoria = models.ForeignKey(Categoria, on_delete=models.SET_NULL, null=True, blank=True, related_name="productos")
    codigo = models.CharField(max_length=20)
    nombre = models.CharField(max_length=120)
    descripcion = models.TextField(blank=True)
    unidad = models.CharField(max_length=20, default="unidad")
    precio_venta = models.DecimalField(max_digits=10, decimal_places=2)
    costo = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0"))
    stock_actual = models.IntegerField(default=0)
    stock_minimo = models.IntegerField(default=5)
    unidad_compra = models.PositiveIntegerField(default=1, help_text="Tamaño del paquete en que se compra al proveedor")
    foto = models.ImageField(upload_to="productos/", blank=True, null=True)
    foto_url = models.URLField("enlace de la foto", max_length=400, blank=True,
                               help_text="Se usa cuando no se subió un archivo de foto")
    emoji = models.CharField(max_length=8, blank=True, default="📦")
    publicado = models.BooleanField(default=True, help_text="Visible en la tienda en línea")
    activo = models.BooleanField(default=True)
    creado = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "producto"
        ordering = ["nombre"]
        indexes = [models.Index(fields=["negocio", "activo"], name="producto_negocio_activo_idx")]
        constraints = [
            models.UniqueConstraint(fields=["negocio", "codigo"], name="producto_codigo_unico"),
            models.CheckConstraint(condition=Q(precio_venta__gte=0), name="producto_precio_no_negativo"),
            models.CheckConstraint(condition=Q(stock_actual__gte=0), name="producto_stock_no_negativo"),
            models.CheckConstraint(condition=Q(stock_minimo__gte=0), name="producto_stock_minimo_no_negativo"),
        ]

    def __str__(self):
        return self.nombre

    def actualizar_stock(self, cantidad):
        """Suma (positiva) o resta (negativa) unidades del stock de forma atómica."""
        if cantidad < 0 and self.stock_actual + cantidad < 0:
            raise StockInsuficiente(self)
        Producto.objects.filter(pk=self.pk).update(stock_actual=F("stock_actual") + cantidad)
        self.refresh_from_db(fields=["stock_actual"])

    @property
    def imagen(self):
        """URL de la foto del producto: el archivo subido o, si no hay, el enlace externo."""
        if self.foto:
            return self.foto.url
        return self.foto_url or None

    def necesita_reposicion(self):
        return self.stock_actual <= self.stock_minimo

    @property
    def estado_stock(self):
        if self.stock_actual <= max(1, self.stock_minimo // 2):
            return "CRITICO"
        if self.stock_actual <= self.stock_minimo:
            return "BAJO"
        return "NORMAL"


class MovimientoInventario(models.Model):
    class Tipo(models.TextChoices):
        ENTRADA = "ENTRADA", "Ingreso de mercadería"
        SALIDA = "SALIDA", "Salida por venta"
        AJUSTE = "AJUSTE", "Ajuste de inventario"
        DEVOLUCION = "DEVOLUCION", "Devolución por anulación"

    producto = models.ForeignKey(Producto, on_delete=models.CASCADE, related_name="movimientos")
    tipo = models.CharField(max_length=12, choices=Tipo.choices)
    cantidad = models.IntegerField()
    costo_unitario = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    motivo = models.CharField(max_length=200, blank=True)
    usuario = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    fecha = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "movimiento_inventario"
        ordering = ["-fecha"]


class Faltante(models.Model):
    """Día en que un producto no estuvo disponible (demanda no atendida)."""
    producto = models.ForeignKey(Producto, on_delete=models.CASCADE, related_name="faltantes")
    fecha = models.DateField()

    class Meta:
        db_table = "faltante"
        constraints = [models.UniqueConstraint(fields=["producto", "fecha"], name="faltante_unico_por_dia")]
