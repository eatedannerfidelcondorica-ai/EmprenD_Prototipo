from django.conf import settings
from django.core.cache import cache
from django.utils import timezone
from django.db.models import Avg, Count, DecimalField, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import Bitacora, Negocio, Prospecto, Resena, Usuario
from .permissions import EsAdministrador, EsComprador, EsDuenoDelNegocio
from .serializers import (AdminNegocioSerializer, AdminUsuarioSerializer, BitacoraSerializer, CambiarPasswordSerializer,
                          NegocioPublicoSerializer, NegocioSerializer, ProspectoSerializer, RegistroSerializer,
                          ResenaSerializer, TokenSerializer, UsuarioSerializer)
from .utils import ip_cliente, registrar


class LoginView(TokenObtainPairView):
    """Inicio de sesión con bloqueo temporal tras intentos fallidos."""
    serializer_class = TokenSerializer

    def post(self, request, *args, **kwargs):
        email = str(request.data.get("email", "")).lower().strip()
        clave = f"login-fallos:{email}"
        fallos = cache.get(clave, 0)
        if fallos >= settings.LOGIN_MAX_INTENTOS:
            return Response({"detalle": f"Cuenta bloqueada temporalmente por intentos fallidos. Intente de nuevo en {settings.LOGIN_BLOQUEO_MIN} minutos."},
                            status=status.HTTP_429_TOO_MANY_REQUESTS)
        try:
            resp = super().post(request, *args, **kwargs)
        except Exception:
            fallos += 1
            cache.set(clave, fallos, settings.LOGIN_BLOQUEO_MIN * 60)
            registrar(request, "LOGIN_FALLIDO", "usuario", "", email)
            restantes = settings.LOGIN_MAX_INTENTOS - fallos
            msg = "Correo o contraseña incorrectos."
            if 0 < restantes <= 2:
                msg += f" Le quedan {restantes} intento(s)."
            if restantes <= 0:
                msg = f"Cuenta bloqueada temporalmente por intentos fallidos. Intente de nuevo en {settings.LOGIN_BLOQUEO_MIN} minutos."
            return Response({"detalle": msg}, status=status.HTTP_401_UNAUTHORIZED)
        u = Usuario.objects.get(email=email)
        if u.dos_pasos:
            from .extra import verificar_codigo
            codigo = request.data.get("codigo")
            if not codigo:
                # contraseña correcta: falta el código de la aplicación de autenticación
                return Response({"requiere_2fa": True,
                                 "detalle": "Ingrese el código de 6 dígitos de su aplicación de autenticación."})
            if not verificar_codigo(u, codigo):
                fallos += 1
                cache.set(clave, fallos, settings.LOGIN_BLOQUEO_MIN * 60)
                registrar(request, "LOGIN_FALLIDO", "usuario", u.pk, "código 2FA incorrecto")
                return Response({"detalle": "El código de verificación no es correcto.", "requiere_2fa": True},
                                status=status.HTTP_401_UNAUTHORIZED)
        cache.delete(clave)
        Usuario.objects.filter(pk=u.pk).update(last_login=timezone.now())
        Bitacora.objects.create(usuario=u, accion="LOGIN", entidad="usuario", entidad_id=str(u.pk), ip=ip_cliente(request))
        return resp


class RegistroView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = RegistroSerializer
    throttle_classes = [AnonRateThrottle]

    def create(self, request, *args, **kwargs):
        s = self.get_serializer(data=request.data)
        s.is_valid(raise_exception=True)
        u = s.save()
        refresh = RefreshToken.for_user(u)
        registrar(request, "REGISTRO", "usuario", u.pk, u.rol)
        return Response({"access": str(refresh.access_token), "refresh": str(refresh),
                         "usuario": UsuarioSerializer(u).data}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
def logout(request):
    try:
        RefreshToken(request.data.get("refresh")).blacklist()
    except (TokenError, Exception):
        pass
    return Response(status=204)


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UsuarioSerializer

    def get_object(self):
        return self.request.user


@api_view(["POST"])
def cambiar_password(request):
    s = CambiarPasswordSerializer(data=request.data, context={"request": request})
    s.is_valid(raise_exception=True)
    request.user.set_password(s.validated_data["nueva"])
    request.user.save()
    registrar(request, "CAMBIO_PASSWORD", "usuario", request.user.pk)
    return Response({"detalle": "Contraseña actualizada."})


class MiNegocioView(generics.RetrieveUpdateAPIView):
    serializer_class = NegocioSerializer
    permission_classes = [EsDuenoDelNegocio]

    def get_object(self):
        return self.request.user.negocio_activo

    def perform_update(self, serializer):
        serializer.save()
        registrar(self.request, "EDITAR_NEGOCIO", "negocio", serializer.instance.pk)


def negocios_publicos():
    return (Negocio.objects.filter(estado=Negocio.Estado.ACTIVO)
            .annotate(calificacion=Coalesce(Avg("resenas__calificacion"), Value(0.0)),
                      n_resenas=Count("resenas", distinct=True),
                      n_productos=Count("productos", filter=Q(productos__activo=True, productos__publicado=True), distinct=True)))


class NegocioPublicoViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [AllowAny]
    serializer_class = NegocioPublicoSerializer
    pagination_class = None

    def get_queryset(self):
        qs = negocios_publicos()
        rubro = self.request.query_params.get("rubro")
        return qs.filter(rubro=rubro) if rubro else qs

    @action(detail=True, methods=["get"])
    def resenas(self, request, pk=None):
        return Response(ResenaSerializer(Resena.objects.filter(negocio_id=pk).select_related("comprador")[:30], many=True).data)


class ResenaView(generics.CreateAPIView):
    permission_classes = [EsComprador]
    serializer_class = ResenaSerializer

    def create(self, request, *args, **kwargs):
        s = self.get_serializer(data=request.data)
        s.is_valid(raise_exception=True)
        obj, _ = Resena.objects.update_or_create(
            negocio=s.validated_data["negocio"], comprador=request.user,
            defaults={"calificacion": s.validated_data["calificacion"], "comentario": s.validated_data.get("comentario", "")})
        return Response(ResenaSerializer(obj).data, status=201)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([AnonRateThrottle])
def crear_prospecto(request):
    s = ProspectoSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    s.save()
    return Response({"detalle": "¡Gracias! Nos comunicaremos con usted muy pronto."}, status=201)


# ------------------------------------------------------------------ administración
class AdminUsuarioViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [EsAdministrador]
    serializer_class = AdminUsuarioSerializer

    def get_queryset(self):
        qs = Usuario.objects.select_related("negocio").order_by("-date_joined")
        q = self.request.query_params.get("q")
        rol = self.request.query_params.get("rol")
        if q:
            qs = qs.filter(Q(nombre__icontains=q) | Q(apellido__icontains=q) | Q(email__icontains=q))
        if rol:
            qs = qs.filter(rol=rol)
        return qs

    def perform_update(self, serializer):
        if serializer.instance == self.request.user and serializer.validated_data.get("is_active") is False:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"detalle": "No puede desactivar su propia cuenta."})
        serializer.save()
        registrar(self.request, "ADMIN_EDITAR_USUARIO", "usuario", serializer.instance.pk, str(serializer.validated_data))


class AdminNegocioViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [EsAdministrador]
    serializer_class = AdminNegocioSerializer
    pagination_class = None

    def get_queryset(self):
        return (Negocio.objects.select_related("propietario")
                .annotate(n_productos=Count("productos", filter=Q(productos__activo=True), distinct=True),
                          ventas_total=Coalesce(Subquery(self._total_ventas()), Value(0), output_field=DecimalField())))

    @staticmethod
    def _total_ventas():
        # subconsulta: evita que el conteo de productos multiplique la suma de ventas
        from apps.ventas.models import Venta
        return (Venta.objects.filter(negocio=OuterRef("pk"), anulada=False).order_by().values("negocio")
                .annotate(t=Sum("total")).values("t"))

    def perform_update(self, serializer):
        serializer.save()
        registrar(self.request, "ADMIN_EDITAR_NEGOCIO", "negocio", serializer.instance.pk, str(serializer.validated_data))


class AdminProspectoViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [EsAdministrador]
    serializer_class = ProspectoSerializer
    queryset = Prospecto.objects.all()


class AdminBitacoraViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    permission_classes = [EsAdministrador]
    serializer_class = BitacoraSerializer
    queryset = Bitacora.objects.select_related("usuario")
