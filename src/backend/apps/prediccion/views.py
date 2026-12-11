from datetime import timedelta

import numpy as np
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.cuentas.permissions import EsAdministrador, EsDuenoDelNegocio
from apps.cuentas.utils import registrar
from apps.inventario.models import Producto
from apps.ventas.models import DetalleVenta, Venta

from . import ml
from .asistente import recomendaciones
from .models import Alerta, ModeloPredictivo, Prediccion


class ModeloSerializer(serializers.ModelSerializer):
    class Meta:
        model = ModeloPredictivo
        fields = "__all__"


class AlertaSerializer(serializers.ModelSerializer):
    producto_nombre = serializers.CharField(source="producto.nombre", read_only=True, default="")
    producto_emoji = serializers.CharField(source="producto.emoji", read_only=True, default="")
    producto_foto = serializers.CharField(source="producto.imagen", read_only=True, default=None)
    stock_actual = serializers.IntegerField(source="producto.stock_actual", read_only=True, default=None)
    tipo_nombre = serializers.CharField(source="get_tipo_display", read_only=True)

    class Meta:
        model = Alerta
        fields = ["id", "tipo", "tipo_nombre", "mensaje", "cantidad_sugerida", "estado", "creada", "atendida_en",
                  "producto", "producto_nombre", "producto_emoji", "producto_foto", "stock_actual"]
        read_only_fields = [f for f in fields if f != "estado"]


class AlertaViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [EsDuenoDelNegocio]
    serializer_class = AlertaSerializer
    pagination_class = None

    def get_queryset(self):
        qs = Alerta.objects.filter(negocio=self.request.user.negocio_activo).select_related("producto")
        if self.action != "list":
            return qs
        estado = self.request.query_params.get("estado", "PENDIENTE")
        if estado != "TODAS":
            qs = qs.filter(estado=estado)
        return qs

    def list(self, request, *args, **kwargs):
        return Response(self.get_serializer(self.get_queryset()[:200], many=True).data)

    def perform_update(self, serializer):
        estado = serializer.validated_data.get("estado")
        if estado not in (Alerta.Estado.ATENDIDA, Alerta.Estado.DESCARTADA):
            raise ValidationError({"estado": "Solo puede marcar la alerta como atendida o descartada."})
        serializer.save(atendida_en=timezone.now())


def modelo_activo_dict():
    mp = ModeloPredictivo.objects.filter(activo=True).first()
    return ModeloSerializer(mp).data if mp else None


@api_view(["GET"])
@permission_classes([EsDuenoDelNegocio])
def predicciones_negocio(request):
    return Response({"modelo": modelo_activo_dict(), "productos": filas_predicciones(request.user.negocio_activo)})


def filas_predicciones(negocio):
    preds = {}
    for p in Prediccion.objects.filter(producto__negocio=negocio).order_by("producto_id", "-semana_inicio"):
        preds.setdefault(p.producto_id, p)
    hace8 = timezone.now() - timedelta(weeks=8)
    prom = dict(DetalleVenta.objects.filter(venta__negocio=negocio, venta__anulada=False, venta__fecha_hora__gte=hace8)
                .values_list("producto").annotate(t=Sum("cantidad")).values_list("producto", "t"))
    filas = []
    for prod in Producto.objects.filter(negocio=negocio, activo=True).select_related("categoria"):
        p = preds.get(prod.id)
        filas.append({
            "producto_id": prod.id, "nombre": prod.nombre, "emoji": prod.emoji, "foto": prod.imagen, "unidad": prod.unidad,
            "categoria": prod.categoria.nombre if prod.categoria else "", "stock_actual": prod.stock_actual,
            "promedio_semanal": round((prom.get(prod.id) or 0) / 8, 1),
            "semana_inicio": p.semana_inicio if p else None,
            "cantidad": round(p.cantidad_predicha, 1) if p else None,
            "limite_inferior": round(p.limite_inferior, 1) if p else None,
            "limite_superior": round(p.limite_superior, 1) if p else None,
            "seguridad": p.inventario_seguridad if p else None,
            "sugerida": p.cantidad_sugerida if p else None,
            "explicacion": p.explicacion if p else "",
            "metodo": p.metodo if p else None,
        })
    filas.sort(key=lambda f: (f["sugerida"] is None, -(f["sugerida"] or 0), -(f["cantidad"] or 0)))
    return filas


@api_view(["GET"])
@permission_classes([EsDuenoDelNegocio])
def prediccion_producto(request, pk):
    try:
        prod = Producto.objects.get(pk=pk, negocio=request.user.negocio_activo)
    except Producto.DoesNotExist:
        raise ValidationError({"detalle": "Producto no encontrado."})
    p = Prediccion.objects.filter(producto=prod).order_by("-semana_inicio").first()
    return Response({
        "producto": {"id": prod.id, "nombre": prod.nombre, "emoji": prod.emoji, "foto": prod.imagen, "unidad": prod.unidad,
                     "stock_actual": prod.stock_actual, "stock_minimo": prod.stock_minimo, "unidad_compra": prod.unidad_compra},
        "historial": ml.serie_producto(prod, 26),
        "prediccion": None if not p else {
            "semana_inicio": p.semana_inicio, "cantidad": round(p.cantidad_predicha, 1),
            "limite_inferior": round(p.limite_inferior, 1), "limite_superior": round(p.limite_superior, 1),
            "seguridad": p.inventario_seguridad, "sugerida": p.cantidad_sugerida,
            "explicacion": p.explicacion, "metodo": p.metodo},
        "modelo": modelo_activo_dict(),
        "minimo_semanas": ml.MIN_SEMANAS_HISTORIAL,
    })


@api_view(["POST"])
@permission_classes([EsDuenoDelNegocio])
def actualizar_predicciones(request):
    try:
        n = ml.generar_predicciones(negocio=request.user.negocio_activo)
    except ValueError as e:
        raise ValidationError({"detalle": str(e)})
    registrar(request, "ACTUALIZAR_PREDICCIONES", "negocio", request.user.negocio_activo.pk, str(n))
    return Response({"detalle": f"Se actualizaron {n} predicciones.", "n": n})


@api_view(["GET"])
@permission_classes([EsDuenoDelNegocio])
def asistente(request):
    negocio = request.user.negocio_activo
    hoy = timezone.now()
    vs = Venta.objects.filter(negocio=negocio, anulada=False)
    s1 = vs.filter(fecha_hora__gte=hoy - timedelta(days=7)).aggregate(t=Sum("total"))["t"] or 0
    s0 = vs.filter(fecha_hora__gte=hoy - timedelta(days=14), fecha_hora__lt=hoy - timedelta(days=7)).aggregate(t=Sum("total"))["t"] or 0
    top = list(DetalleVenta.objects.filter(venta__negocio=negocio, venta__anulada=False, venta__fecha_hora__gte=hoy - timedelta(days=30))
               .values("producto__nombre").annotate(u=Sum("cantidad"), b=Sum("subtotal")).order_by("-b")[:5])
    preds = filas_predicciones(negocio)
    ctx = {
        "negocio": negocio.nombre, "rubro": negocio.get_rubro_display(),
        "ventas": {"semana_actual": float(s1), "semana_anterior": float(s0)},
        "semana_pago_anterior": any((timezone.localdate() - timedelta(days=k)).day <= 5 for k in range(7, 14)),
        "top": [{"nombre": t["producto__nombre"], "unidades": t["u"], "bs": float(t["b"])} for t in top],
        "predicciones": [{"nombre": p["nombre"], "unidad": p["unidad"], "cantidad": p["cantidad"], "sugerida": p["sugerida"],
                          "promedio": p["promedio_semanal"], "stock": p["stock_actual"]} for p in preds if p["cantidad"] is not None],
        "modelo": modelo_activo_dict(),
    }
    return Response(recomendaciones(ctx))


class ModeloAdminViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    permission_classes = [EsAdministrador]
    serializer_class = ModeloSerializer
    queryset = ModeloPredictivo.objects.all()
    pagination_class = None

    @action(detail=False, methods=["post"])
    def entrenar(self, request):
        try:
            mp = ml.entrenar()
            n = ml.generar_predicciones()
        except ValueError as e:
            raise ValidationError({"detalle": str(e)})
        registrar(request, "ENTRENAR_MODELO", "modelo_predictivo", mp.pk, f"{mp.algoritmo} WAPE {mp.wape}")
        return Response({"modelo": ModeloSerializer(mp).data, "predicciones": n})
