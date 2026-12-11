from datetime import datetime, time, timedelta

from django.db.models import Prefetch
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.cuentas.models import Usuario
from apps.cuentas.permissions import EsComprador, EsDuenoDelNegocio, EsPersonalDelNegocio
from apps.cuentas.utils import registrar

from .models import Pedido, Transaccion, Venta
from .serializers import CrearPedidoSerializer, PedidoSerializer, TransaccionSerializer, VentaSerializer
from .services import ServicioPedidos, ServicioVentas


def rango_fechas(params):
    tz = timezone.get_current_timezone()
    desde = params.get("desde")
    hasta = params.get("hasta")
    d = timezone.make_aware(datetime.combine(datetime.fromisoformat(desde).date(), time.min), tz) if desde else None
    h = timezone.make_aware(datetime.combine(datetime.fromisoformat(hasta).date(), time.max), tz) if hasta else None
    return d, h


class VentaViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    """Controlador del módulo de ventas."""
    permission_classes = [EsPersonalDelNegocio]
    serializer_class = VentaSerializer
    escritura_empleado = True

    def get_queryset(self):
        qs = (Venta.objects.filter(negocio=self.request.user.negocio_activo)
              .select_related("usuario").prefetch_related("detalles__producto"))
        try:
            d, h = rango_fechas(self.request.query_params)
        except ValueError:
            raise ValidationError({"detalle": "Fecha no válida."})
        if d:
            qs = qs.filter(fecha_hora__gte=d)
        if h:
            qs = qs.filter(fecha_hora__lte=h)
        if self.request.query_params.get("canal"):
            qs = qs.filter(canal=self.request.query_params["canal"])
        if self.request.query_params.get("anuladas") == "0":
            qs = qs.filter(anulada=False)
        return qs

    def create(self, request, *args, **kwargs):
        datos = self.get_serializer(data=request.data)
        datos.is_valid(raise_exception=True)
        v = datos.validated_data
        negocio = request.user.negocio_activo
        id_cliente = v.get("id_cliente")
        if id_cliente:
            # venta registrada sin conexión que se vuelve a enviar: no se duplica
            previa = Venta.objects.filter(id_cliente=id_cliente, negocio=negocio).first()
            if previa:
                return Response(VentaSerializer(self.get_queryset().get(pk=previa.pk)).data, status=status.HTTP_200_OK)
        fecha = None
        if v.get("fecha_hora_cliente"):
            f = v["fecha_hora_cliente"]
            ahora = timezone.now()
            if ahora - timedelta(days=7) <= f <= ahora + timedelta(minutes=5):
                fecha = min(f, ahora)
        try:
            venta = ServicioVentas.registrar_venta(negocio, request.user, v["items"],
                                                   metodo_pago=v.get("metodo_pago", Venta.Metodo.EFECTIVO), fecha_hora=fecha,
                                                   id_cliente=id_cliente, sin_conexion=bool(v.get("fecha_hora_cliente")))
        except ValueError as e:
            raise ValidationError({"detalle": str(e)})
        registrar(request, "REGISTRAR_VENTA", "venta", venta.pk, f"Bs {venta.total}")
        venta = self.get_queryset().get(pk=venta.pk)
        return Response(VentaSerializer(venta).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def anular(self, request, pk=None):
        if request.user.rol == Usuario.Rol.EMPLEADO:
            raise PermissionDenied("Solo el dueño del negocio puede anular ventas.")
        venta = self.get_object()
        motivo = str(request.data.get("motivo", "")).strip()
        if not motivo:
            raise ValidationError({"motivo": "Indique el motivo de la anulación."})
        try:
            ServicioVentas.anular_venta(venta, request.user, motivo)
        except ValueError as e:
            raise ValidationError({"detalle": str(e)})
        registrar(request, "ANULAR_VENTA", "venta", venta.pk, motivo)
        return Response(VentaSerializer(self.get_queryset().get(pk=venta.pk)).data)


class PedidoNegocioViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    permission_classes = [EsPersonalDelNegocio]
    serializer_class = PedidoSerializer
    escritura_empleado = True

    def get_queryset(self):
        qs = Pedido.objects.filter(negocio=self.request.user.negocio_activo).select_related("comprador", "negocio").prefetch_related("detalles__producto")
        if self.request.query_params.get("estado"):
            qs = qs.filter(estado=self.request.query_params["estado"])
        return qs

    @action(detail=True, methods=["post"])
    def estado(self, request, pk=None):
        pedido = self.get_object()
        nuevo = request.data.get("estado")
        if nuevo not in Pedido.Estado.values:
            raise ValidationError({"estado": "Estado no válido."})
        try:
            ServicioPedidos.cambiar_estado(pedido, nuevo, request.user)
        except ValueError as e:
            raise ValidationError({"detalle": str(e)})
        registrar(request, "PEDIDO_ESTADO", "pedido", pedido.pk, nuevo)
        return Response(PedidoSerializer(self.get_queryset().get(pk=pedido.pk)).data)


class MisPedidosViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    permission_classes = [EsComprador]
    serializer_class = PedidoSerializer
    pagination_class = None

    def get_queryset(self):
        return Pedido.objects.filter(comprador=self.request.user).select_related("negocio").prefetch_related("detalles__producto")

    def create(self, request, *args, **kwargs):
        s = CrearPedidoSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        try:
            pedidos = ServicioPedidos.crear_pedidos(request.user, v["items"], v["tipo_entrega"], v["metodo_pago"],
                                                    v.get("direccion_entrega", ""), v.get("telefono_contacto", ""), v.get("nota", ""))
        except ValueError as e:
            raise ValidationError({"detalle": str(e)})
        except Exception as e:
            if e.__class__.__name__ in ("DoesNotExist", "StockInsuficiente"):
                raise ValidationError({"detalle": str(e) if e.__class__.__name__ == "StockInsuficiente" else "Un producto ya no está disponible."})
            raise
        registrar(request, "CREAR_PEDIDO", "pedido", ",".join(str(p.pk) for p in pedidos))
        return Response(PedidoSerializer(pedidos, many=True).data, status=201)

    @action(detail=True, methods=["post"])
    def cancelar(self, request, pk=None):
        pedido = self.get_object()
        if pedido.estado != Pedido.Estado.PENDIENTE:
            raise ValidationError({"detalle": "Solo puede cancelar pedidos pendientes."})
        ServicioPedidos.cambiar_estado(pedido, Pedido.Estado.CANCELADO, request.user)
        return Response(PedidoSerializer(pedido).data)


class TransaccionViewSet(viewsets.ModelViewSet):
    permission_classes = [EsDuenoDelNegocio]
    serializer_class = TransaccionSerializer

    def get_queryset(self):
        qs = Transaccion.objects.filter(negocio=self.request.user.negocio_activo)
        if self.request.query_params.get("tipo"):
            qs = qs.filter(tipo=self.request.query_params["tipo"])
        return qs

    def perform_create(self, serializer):
        serializer.save(negocio=self.request.user.negocio_activo)
