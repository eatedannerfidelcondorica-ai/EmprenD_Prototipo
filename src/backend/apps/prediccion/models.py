from django.db import models

from apps.cuentas.models import Negocio
from apps.inventario.models import Producto


class ModeloPredictivo(models.Model):
    algoritmo = models.CharField(max_length=40)
    version = models.PositiveIntegerField(default=1)
    fecha_entrenamiento = models.DateTimeField(auto_now_add=True)
    mae = models.FloatField(null=True)
    rmse = models.FloatField(null=True)
    mape = models.FloatField(null=True)
    wape = models.FloatField(null=True)
    wape_referencia = models.FloatField(null=True)
    mejora_pct = models.FloatField(null=True)
    n_productos = models.IntegerField(default=0)
    n_registros = models.IntegerField(default=0)
    semanas_prueba = models.IntegerField(default=8)
    archivo = models.CharField(max_length=200, blank=True)
    comparativa = models.JSONField(default=list, blank=True)
    importancia_variables = models.JSONField(default=list, blank=True)
    activo = models.BooleanField(default=False)

    class Meta:
        db_table = "modelo_predictivo"
        ordering = ["-fecha_entrenamiento"]

    def __str__(self):
        return f"{self.algoritmo} v{self.version}"


class Prediccion(models.Model):
    producto = models.ForeignKey(Producto, on_delete=models.CASCADE, related_name="predicciones")
    modelo = models.ForeignKey(ModeloPredictivo, on_delete=models.SET_NULL, null=True)
    semana_inicio = models.DateField()
    cantidad_predicha = models.FloatField()
    limite_inferior = models.FloatField()
    limite_superior = models.FloatField()
    inventario_seguridad = models.IntegerField(default=0)
    cantidad_sugerida = models.IntegerField(default=0)
    explicacion = models.CharField(max_length=300, blank=True)
    metodo = models.CharField(max_length=12, default="MODELO")  # MODELO o SIMILARES (producto nuevo)
    creado = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "prediccion"
        ordering = ["-semana_inicio"]
        constraints = [models.UniqueConstraint(fields=["producto", "semana_inicio"], name="prediccion_unica_semana")]
        indexes = [models.Index(fields=["semana_inicio"], name="prediccion_semana_idx")]


class Alerta(models.Model):
    class Tipo(models.TextChoices):
        STOCK_MINIMO = "STOCK_MINIMO", "Stock mínimo"
        REPOSICION = "REPOSICION", "Reposición según predicción"
        PEDIDO = "PEDIDO", "Pedido nuevo"

    class Estado(models.TextChoices):
        PENDIENTE = "PENDIENTE", "Pendiente"
        ATENDIDA = "ATENDIDA", "Atendida"
        DESCARTADA = "DESCARTADA", "Descartada"
        EXPIRADA = "EXPIRADA", "Expirada"

    negocio = models.ForeignKey(Negocio, on_delete=models.CASCADE, related_name="alertas")
    producto = models.ForeignKey(Producto, on_delete=models.CASCADE, null=True, blank=True, related_name="alertas")
    tipo = models.CharField(max_length=14, choices=Tipo.choices)
    mensaje = models.CharField(max_length=250)
    cantidad_sugerida = models.IntegerField(default=0)
    estado = models.CharField(max_length=12, choices=Estado.choices, default=Estado.PENDIENTE)
    creada = models.DateTimeField(auto_now_add=True)
    atendida_en = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "alerta"
        ordering = ["-creada"]
        indexes = [models.Index(fields=["negocio", "estado"], name="alerta_negocio_estado_idx")]

    @classmethod
    def crear_por_stock_minimo(cls, producto):
        existe = cls.objects.filter(producto=producto, tipo=cls.Tipo.STOCK_MINIMO, estado=cls.Estado.PENDIENTE).exists()
        if existe:
            return None
        sugerida = max(producto.stock_minimo * 2 - producto.stock_actual, producto.unidad_compra)
        return cls.objects.create(
            negocio=producto.negocio, producto=producto, tipo=cls.Tipo.STOCK_MINIMO,
            mensaje=f"{producto.nombre} llegó a su stock mínimo: quedan {producto.stock_actual} {producto.unidad}.",
            cantidad_sugerida=sugerida,
        )
