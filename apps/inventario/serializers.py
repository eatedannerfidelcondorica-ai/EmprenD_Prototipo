from rest_framework import serializers

from .models import Categoria, MovimientoInventario, Producto


class CategoriaSerializer(serializers.ModelSerializer):
    n_productos = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Categoria
        fields = ["id", "nombre", "n_productos"]


class FotoMixin:
    """Si el producto no tiene archivo de foto, se devuelve su enlace externo en el campo foto."""

    def to_representation(self, obj):
        data = super().to_representation(obj)
        if not data.get("foto") and getattr(obj, "foto_url", ""):
            data["foto"] = obj.foto_url
        return data


class ProductoSerializer(FotoMixin, serializers.ModelSerializer):
    categoria_nombre = serializers.CharField(source="categoria.nombre", read_only=True, default="")
    estado_stock = serializers.CharField(read_only=True)
    prediccion = serializers.SerializerMethodField()

    class Meta:
        model = Producto
        fields = ["id", "codigo", "nombre", "descripcion", "categoria", "categoria_nombre", "unidad", "precio_venta",
                  "costo", "stock_actual", "stock_minimo", "unidad_compra", "foto", "foto_url", "emoji", "publicado", "activo",
                  "estado_stock", "prediccion", "creado"]
        read_only_fields = ["id", "stock_actual", "activo", "creado"]
        extra_kwargs = {"codigo": {"required": False, "allow_blank": True}}

    def get_prediccion(self, obj):
        p = getattr(obj, "_prediccion", None)
        if p is None:
            return None
        return {"semana_inicio": p.semana_inicio, "cantidad": round(p.cantidad_predicha, 1),
                "sugerida": p.cantidad_sugerida}

    def validate_precio_venta(self, v):
        if v < 0:
            raise serializers.ValidationError("El precio no puede ser negativo.")
        if v == 0:
            # Corrección del defecto hallado en CP09: un producto no puede venderse a Bs 0.
            raise serializers.ValidationError("El precio debe ser mayor a cero.")
        return v

    def validate_stock_minimo(self, v):
        if v < 0:
            raise serializers.ValidationError("El stock mínimo no puede ser negativo.")
        return v

    def validate_categoria(self, c):
        req = self.context["request"]
        if c and c.negocio_id != req.user.negocio_activo.id:
            raise serializers.ValidationError("Categoría no válida.")
        return c

    def to_representation(self, obj):
        data = super().to_representation(obj)
        req = self.context.get("request")
        if req is not None and getattr(req.user, "rol", "") == "EMPLEADO":
            data.pop("costo", None)  # el empleado no ve costos ni márgenes
        return data


class ProductoCrearSerializer(ProductoSerializer):
    stock_inicial = serializers.IntegerField(write_only=True, required=False, min_value=0, default=0)

    class Meta(ProductoSerializer.Meta):
        fields = ProductoSerializer.Meta.fields + ["stock_inicial"]


class ProductoTiendaSerializer(FotoMixin, serializers.ModelSerializer):
    negocio_id = serializers.IntegerField(source="negocio.id", read_only=True)
    negocio_nombre = serializers.CharField(source="negocio.nombre", read_only=True)
    negocio_rubro = serializers.CharField(source="negocio.get_rubro_display", read_only=True)
    categoria_nombre = serializers.CharField(source="categoria.nombre", read_only=True, default="")
    disponible = serializers.SerializerMethodField()

    class Meta:
        model = Producto
        fields = ["id", "nombre", "descripcion", "unidad", "precio_venta", "foto", "emoji", "categoria_nombre",
                  "negocio_id", "negocio_nombre", "negocio_rubro", "stock_actual", "disponible"]

    def get_disponible(self, obj):
        return obj.stock_actual > 0


class MovimientoSerializer(serializers.ModelSerializer):
    producto_nombre = serializers.CharField(source="producto.nombre", read_only=True)
    usuario_nombre = serializers.CharField(source="usuario.nombre", read_only=True, default="")

    class Meta:
        model = MovimientoInventario
        fields = ["id", "producto", "producto_nombre", "tipo", "cantidad", "costo_unitario", "motivo", "fecha", "usuario_nombre"]
        read_only_fields = ["id", "fecha"]

    def validate(self, attrs):
        req = self.context["request"]
        if attrs["producto"].negocio_id != req.user.negocio_activo.id:
            raise serializers.ValidationError({"producto": "Producto no válido."})
        if attrs["tipo"] not in (MovimientoInventario.Tipo.ENTRADA, MovimientoInventario.Tipo.AJUSTE):
            raise serializers.ValidationError({"tipo": "Solo se registran ingresos o ajustes manuales."})
        if attrs["tipo"] == MovimientoInventario.Tipo.ENTRADA and attrs["cantidad"] <= 0:
            raise serializers.ValidationError({"cantidad": "La cantidad del ingreso debe ser mayor a cero."})
        if attrs["cantidad"] == 0:
            raise serializers.ValidationError({"cantidad": "La cantidad no puede ser cero."})
        return attrs
