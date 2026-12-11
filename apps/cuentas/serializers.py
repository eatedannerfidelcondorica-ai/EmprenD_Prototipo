from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.db import models
from django.db.models import Avg, Count
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import Bitacora, Negocio, Prospecto, Resena, Usuario


class UsuarioSerializer(serializers.ModelSerializer):
    negocio_id = serializers.SerializerMethodField()
    negocio_nombre = serializers.SerializerMethodField()
    negocio_qr = serializers.SerializerMethodField()
    negocio_telefono = serializers.SerializerMethodField()

    class Meta:
        model = Usuario
        fields = ["id", "email", "nombre", "apellido", "telefono", "rol", "foto", "is_active", "date_joined",
                  "negocio_id", "negocio_nombre", "negocio_qr", "negocio_telefono", "dos_pasos"]
        read_only_fields = ["id", "email", "rol", "is_active", "date_joined", "dos_pasos"]

    def get_negocio_id(self, obj):
        n = obj.negocio_activo
        return n.id if n else None

    def get_negocio_nombre(self, obj):
        n = obj.negocio_activo
        return n.nombre if n else None

    def get_negocio_qr(self, obj):
        n = obj.negocio_activo
        return n.qr_pago.url if n and n.qr_pago else None

    def get_negocio_telefono(self, obj):
        n = obj.negocio_activo
        return n.telefono if n else ""


class TokenSerializer(TokenObtainPairSerializer):
    default_error_messages = {"no_active_account": "Correo o contraseña incorrectos."}

    def validate(self, attrs):
        attrs[self.username_field] = attrs.get(self.username_field, "").lower().strip()
        data = super().validate(attrs)
        data["usuario"] = UsuarioSerializer(self.user, context=self.context).data
        return data


class RegistroSerializer(serializers.Serializer):
    nombre = serializers.CharField(max_length=80)
    apellido = serializers.CharField(max_length=80, required=False, allow_blank=True)
    email = serializers.EmailField()
    telefono = serializers.CharField(max_length=20, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True)
    rol = serializers.ChoiceField(choices=[Usuario.Rol.EMPRENDEDOR, Usuario.Rol.COMPRADOR])
    nombre_negocio = serializers.CharField(max_length=120, required=False, allow_blank=True)
    rubro = serializers.ChoiceField(choices=Negocio.Rubro.choices, required=False)
    codigo_referido = serializers.CharField(max_length=12, required=False, allow_blank=True)

    def validate_codigo_referido(self, v):
        v = (v or "").strip().upper()
        if v and not Negocio.objects.filter(codigo_referido=v).exists():
            raise serializers.ValidationError("El código de invitación no existe.")
        return v

    def validate_email(self, v):
        v = v.lower().strip()
        if Usuario.objects.filter(email=v).exists():
            raise serializers.ValidationError("Ese correo ya está registrado.")
        return v

    def validate(self, attrs):
        validate_password(attrs["password"])
        if attrs["rol"] == Usuario.Rol.EMPRENDEDOR and not attrs.get("nombre_negocio", "").strip():
            raise serializers.ValidationError({"nombre_negocio": "Indique el nombre de su negocio."})
        return attrs

    @transaction.atomic
    def create(self, data):
        u = Usuario.objects.create_user(
            email=data["email"], password=data["password"], nombre=data["nombre"].strip(),
            apellido=data.get("apellido", "").strip(), telefono=data.get("telefono", ""), rol=data["rol"])
        if u.rol == Usuario.Rol.EMPRENDEDOR:
            ref = Negocio.objects.filter(codigo_referido=data.get("codigo_referido") or "-").first()
            Negocio.objects.create(propietario=u, nombre=data["nombre_negocio"].strip(),
                                   rubro=data.get("rubro") or Negocio.Rubro.ABARROTES, telefono=u.telefono,
                                   referido_por=ref, meses_gratis=1 if ref else 0)
            if ref:
                # programa de referidos: un mes gratis para quien invita y otro para el nuevo negocio
                Negocio.objects.filter(pk=ref.pk).update(meses_gratis=models.F("meses_gratis") + 1)
        return u


class CambiarPasswordSerializer(serializers.Serializer):
    actual = serializers.CharField()
    nueva = serializers.CharField()

    def validate(self, attrs):
        if not self.context["request"].user.check_password(attrs["actual"]):
            raise serializers.ValidationError({"actual": "La contraseña actual no es correcta."})
        validate_password(attrs["nueva"], self.context["request"].user)
        return attrs


class NegocioSerializer(serializers.ModelSerializer):
    propietario_nombre = serializers.CharField(source="propietario.nombre_completo", read_only=True)
    rubro_nombre = serializers.CharField(source="get_rubro_display", read_only=True)
    n_referidos = serializers.SerializerMethodField()

    class Meta:
        model = Negocio
        fields = ["id", "nombre", "rubro", "rubro_nombre", "descripcion", "direccion", "zona", "ciudad", "telefono",
                  "horario", "logo", "qr_pago", "acepta_delivery", "estado", "creado", "propietario_nombre",
                  "codigo_referido", "meses_gratis", "n_referidos"]
        read_only_fields = ["id", "estado", "creado", "codigo_referido", "meses_gratis"]

    def get_n_referidos(self, obj):
        return obj.referidos.count()


class NegocioPublicoSerializer(serializers.ModelSerializer):
    rubro_nombre = serializers.CharField(source="get_rubro_display", read_only=True)
    calificacion = serializers.FloatField(read_only=True)
    n_resenas = serializers.IntegerField(read_only=True)
    n_productos = serializers.IntegerField(read_only=True)

    class Meta:
        model = Negocio
        fields = ["id", "nombre", "rubro", "rubro_nombre", "descripcion", "direccion", "zona", "ciudad", "telefono",
                  "horario", "logo", "qr_pago", "acepta_delivery", "calificacion", "n_resenas", "n_productos"]


class ResenaSerializer(serializers.ModelSerializer):
    comprador_nombre = serializers.CharField(source="comprador.nombre", read_only=True)

    class Meta:
        model = Resena
        fields = ["id", "negocio", "calificacion", "comentario", "fecha", "comprador_nombre"]
        read_only_fields = ["id", "fecha", "comprador_nombre"]


class AdminUsuarioSerializer(UsuarioSerializer):
    class Meta(UsuarioSerializer.Meta):
        fields = UsuarioSerializer.Meta.fields + ["last_login"]
        read_only_fields = ["id", "email", "rol", "date_joined", "last_login"]


class AdminNegocioSerializer(NegocioSerializer):
    propietario_email = serializers.CharField(source="propietario.email", read_only=True)
    n_productos = serializers.IntegerField(read_only=True)
    ventas_total = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta(NegocioSerializer.Meta):
        fields = NegocioSerializer.Meta.fields + ["propietario_email", "n_productos", "ventas_total"]
        read_only_fields = ["id", "creado"]


class ProspectoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Prospecto
        fields = ["id", "nombre", "correo", "telefono", "nombre_negocio", "mensaje", "atendido", "fecha"]
        read_only_fields = ["id", "fecha"]


class BitacoraSerializer(serializers.ModelSerializer):
    usuario_email = serializers.CharField(source="usuario.email", read_only=True, default="")

    class Meta:
        model = Bitacora
        fields = ["id", "usuario_email", "accion", "entidad", "entidad_id", "detalle", "ip", "fecha"]
