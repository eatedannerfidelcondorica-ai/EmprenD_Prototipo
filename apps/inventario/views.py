from django.db import transaction
from django.db.models import Count, Prefetch, Q
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.cuentas.models import Negocio
from apps.cuentas.models import Usuario
from apps.cuentas.permissions import EsDuenoDelNegocio, EsPersonalDelNegocio
from apps.cuentas.utils import registrar
from apps.prediccion.models import Alerta, Prediccion

from .models import Categoria, MovimientoInventario, Producto
from .serializers import (CategoriaSerializer, MovimientoSerializer, ProductoCrearSerializer, ProductoSerializer,
                          ProductoTiendaSerializer)


class CategoriaViewSet(viewsets.ModelViewSet):
    permission_classes = [EsPersonalDelNegocio]
    serializer_class = CategoriaSerializer
    pagination_class = None

    def get_queryset(self):
        return Categoria.objects.filter(negocio=self.request.user.negocio_activo).annotate(
            n_productos=Count("productos", filter=Q(productos__activo=True)))

    def perform_create(self, serializer):
        serializer.save(negocio=self.request.user.negocio_activo)


def adjuntar_predicciones(productos):
    ids = [p.id for p in productos]
    ultimas = {}
    for pr in Prediccion.objects.filter(producto_id__in=ids).order_by("producto_id", "-semana_inicio"):
        ultimas.setdefault(pr.producto_id, pr)
    for p in productos:
        p._prediccion = ultimas.get(p.id)
    return productos


class ProductoViewSet(viewsets.ModelViewSet):
    permission_classes = [EsPersonalDelNegocio]

    def get_serializer_class(self):
        return ProductoCrearSerializer if self.action == "create" else ProductoSerializer

    def get_queryset(self):
        qs = Producto.objects.filter(negocio=self.request.user.negocio_activo).select_related("categoria")
        p = self.request.query_params
        if p.get("todos") != "1":
            qs = qs.filter(activo=True)
        if p.get("q"):
            qs = qs.filter(Q(nombre__icontains=p["q"]) | Q(codigo__icontains=p["q"]))
        if p.get("categoria"):
            qs = qs.filter(categoria_id=p["categoria"])
        return qs

    def list(self, request, *args, **kwargs):
        qs = self.filter_queryset(self.get_queryset())
        estado = request.query_params.get("estado")
        productos = adjuntar_predicciones(list(qs))
        if estado:
            productos = [x for x in productos if x.estado_stock == estado]
        if request.query_params.get("sin_paginar") == "1":
            return Response(ProductoSerializer(productos, many=True, context={"request": request}).data)
        page = self.paginate_queryset(productos)
        return self.get_paginated_response(ProductoSerializer(page, many=True, context={"request": request}).data)

    @transaction.atomic
    def perform_create(self, serializer):
        negocio = self.request.user.negocio_activo
        stock_inicial = serializer.validated_data.pop("stock_inicial", 0)
        codigo = serializer.validated_data.get("codigo") or f"P-{negocio.productos.count() + 1:04d}"
        while Producto.objects.filter(negocio=negocio, codigo=codigo).exists():
            codigo = f"P-{int(codigo.split('-')[-1]) + 1:04d}" if codigo.startswith("P-") else codigo + "-1"
        prod = serializer.save(negocio=negocio, codigo=codigo, stock_actual=0)
        if stock_inicial:
            prod.actualizar_stock(stock_inicial)
            MovimientoInventario.objects.create(producto=prod, tipo=MovimientoInventario.Tipo.ENTRADA,
                                                cantidad=stock_inicial, motivo="Stock inicial", usuario=self.request.user)
        registrar(self.request, "CREAR_PRODUCTO", "producto", prod.pk, prod.nombre)

    def perform_update(self, serializer):
        serializer.save()
        registrar(self.request, "EDITAR_PRODUCTO", "producto", serializer.instance.pk, serializer.instance.nombre)

    def perform_destroy(self, instance):
        # baja lógica: el historial de ventas se conserva para el modelo predictivo
        instance.activo = False
        instance.publicado = False
        instance.save(update_fields=["activo", "publicado"])
        registrar(self.request, "DESACTIVAR_PRODUCTO", "producto", instance.pk, instance.nombre)


class MovimientoViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    permission_classes = [EsPersonalDelNegocio]
    serializer_class = MovimientoSerializer
    escritura_empleado = True

    def get_queryset(self):
        qs = MovimientoInventario.objects.filter(producto__negocio=self.request.user.negocio_activo).select_related("producto", "usuario")
        if self.request.query_params.get("producto"):
            qs = qs.filter(producto_id=self.request.query_params["producto"])
        return qs

    @transaction.atomic
    def perform_create(self, serializer):
        if self.request.user.rol == Usuario.Rol.EMPLEADO and serializer.validated_data.get("tipo") != MovimientoInventario.Tipo.ENTRADA:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"detalle": "Como empleado solo puede registrar ingresos de mercadería."})
        prod = Producto.objects.select_for_update().get(pk=serializer.validated_data["producto"].pk)
        prod.actualizar_stock(serializer.validated_data["cantidad"])
        mov = serializer.save(usuario=self.request.user)
        if mov.tipo == MovimientoInventario.Tipo.ENTRADA:
            # reponer mercadería atiende las alertas pendientes del producto
            from django.utils import timezone
            Alerta.objects.filter(producto=prod, estado=Alerta.Estado.PENDIENTE).update(
                estado=Alerta.Estado.ATENDIDA, atendida_en=timezone.now())
        registrar(self.request, "MOVIMIENTO_INVENTARIO", "producto", prod.pk, f"{mov.tipo} {mov.cantidad}")


class ProductoTiendaViewSet(viewsets.ReadOnlyModelViewSet):
    """Catálogo público de la tienda en línea."""
    permission_classes = [AllowAny]
    serializer_class = ProductoTiendaSerializer

    def get_queryset(self):
        qs = (Producto.objects.filter(activo=True, publicado=True, negocio__estado=Negocio.Estado.ACTIVO)
              .select_related("negocio", "categoria").order_by("-stock_actual", "nombre"))
        p = self.request.query_params
        if p.get("q"):
            qs = qs.filter(Q(nombre__icontains=p["q"]) | Q(negocio__nombre__icontains=p["q"]) | Q(descripcion__icontains=p["q"]))
        if p.get("rubro"):
            qs = qs.filter(negocio__rubro=p["rubro"])
        if p.get("negocio"):
            qs = qs.filter(negocio_id=p["negocio"])
        return qs
