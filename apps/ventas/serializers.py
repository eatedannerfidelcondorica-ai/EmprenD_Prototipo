from rest_framework import serializers

from .models import DetallePedido, DetalleVenta, Pedido, Transaccion, Venta


class ItemSerializer(serializers.Serializer):
    producto_id = serializers.IntegerField()
    cantidad = serializers.IntegerField(min_value=1, max_value=100000)


class DetalleVentaSerializer(serializers.ModelSerializer):
    producto_nombre = serializers.CharField(source="producto.nombre", read_only=True)
    emoji = serializers.CharField(source="producto.emoji", read_only=True)
    foto = serializers.CharField(source="producto.imagen", read_only=True, default=None)

    class Meta:
        model = DetalleVenta
        fields = ["producto", "producto_nombre", "emoji", "foto", "cantidad", "precio_unitario", "subtotal"]


class VentaSerializer(serializers.ModelSerializer):
    detalles = DetalleVentaSerializer(many=True, read_only=True)
    items = ItemSerializer(many=True, write_only=True)
    id_cliente = serializers.UUIDField(required=False, allow_null=True)
    fecha_hora_cliente = serializers.DateTimeField(required=False, write_only=True)
    usuario_nombre = serializers.CharField(source="usuario.nombre", read_only=True, default="")
    n_productos = serializers.SerializerMethodField()

    class Meta:
        model = Venta
        fields = ["id", "fecha_hora", "total", "metodo_pago", "canal", "anulada", "motivo_anulacion",
                  "detalles", "items", "usuario_nombre", "n_productos",
                  "id_cliente", "fecha_hora_cliente", "registrada_sin_conexion"]
        read_only_fields = ["id", "fecha_hora", "total", "canal", "anulada", "motivo_anulacion", "registrada_sin_conexion"]

    def get_n_productos(self, obj):
        return sum(d.cantidad for d in obj.detalles.all())

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError("Agregue al menos un producto.")
        ids = [i["producto_id"] for i in items]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Hay productos repetidos en la venta.")
        negocio = self.context["request"].user.negocio_activo
        validos = set(negocio.productos.filter(id__in=ids, activo=True).values_list("id", flat=True))
        if set(ids) - validos:
            raise serializers.ValidationError("Uno o más productos no pertenecen a su negocio.")
        return items


class DetallePedidoSerializer(serializers.ModelSerializer):
    producto_nombre = serializers.CharField(source="producto.nombre", read_only=True)
    emoji = serializers.CharField(source="producto.emoji", read_only=True)
    foto = serializers.CharField(source="producto.imagen", read_only=True, default=None)

    class Meta:
        model = DetallePedido
        fields = ["producto", "producto_nombre", "emoji", "foto", "cantidad", "precio_unitario", "subtotal"]


class PedidoSerializer(serializers.ModelSerializer):
    detalles = DetallePedidoSerializer(many=True, read_only=True)
    comprador_nombre = serializers.CharField(source="comprador.nombre_completo", read_only=True)
    comprador_email = serializers.CharField(source="comprador.email", read_only=True)
    negocio_nombre = serializers.CharField(source="negocio.nombre", read_only=True)
    negocio_telefono = serializers.CharField(source="negocio.telefono", read_only=True)
    estado_nombre = serializers.CharField(source="get_estado_display", read_only=True)

    class Meta:
        model = Pedido
        fields = ["id", "fecha", "estado", "estado_nombre", "tipo_entrega", "direccion_entrega", "metodo_pago",
                  "telefono_contacto", "nota", "total", "detalles", "comprador_nombre", "comprador_email",
                  "negocio", "negocio_nombre", "negocio_telefono"]


class CrearPedidoSerializer(serializers.Serializer):
    items = ItemSerializer(many=True)
    tipo_entrega = serializers.ChoiceField(choices=Pedido.Entrega.choices)
    metodo_pago = serializers.ChoiceField(choices=[("EFECTIVO", "Efectivo"), ("QR", "QR")])
    direccion_entrega = serializers.CharField(max_length=200, required=False, allow_blank=True)
    telefono_contacto = serializers.CharField(max_length=20, required=False, allow_blank=True)
    nota = serializers.CharField(max_length=300, required=False, allow_blank=True)

    def validate(self, attrs):
        if not attrs["items"]:
            raise serializers.ValidationError({"items": "El carrito está vacío."})
        if attrs["tipo_entrega"] == Pedido.Entrega.DELIVERY and not attrs.get("direccion_entrega", "").strip():
            raise serializers.ValidationError({"direccion_entrega": "Indique la dirección de entrega."})
        return attrs


class TransaccionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Transaccion
        fields = ["id", "tipo", "categoria", "monto", "descripcion", "fecha"]

    def validate_monto(self, v):
        if v <= 0:
            raise serializers.ValidationError("El monto debe ser mayor a cero.")
        return v
