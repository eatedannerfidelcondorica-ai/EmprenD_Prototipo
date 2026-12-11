"""Funciones de cuenta añadidas en la versión 1.1: empleados, verificación en dos pasos y descarga de datos."""
import csv
import io
import json
import zipfile
from datetime import datetime

import pyotp
import segno
from django.contrib.auth.password_validation import validate_password
from django.core.serializers.json import DjangoJSONEncoder
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Usuario
from .permissions import EsDuenoDelNegocio
from .utils import registrar


# ------------------------------------------------------------------ empleados
class EmpleadoSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=True)

    class Meta:
        model = Usuario
        fields = ["id", "email", "nombre", "apellido", "telefono", "is_active", "last_login", "password"]
        read_only_fields = ["id", "is_active", "last_login"]

    def validate_email(self, v):
        v = v.lower().strip()
        if Usuario.objects.filter(email=v).exists():
            raise serializers.ValidationError("Ese correo ya está registrado.")
        return v

    def validate_password(self, v):
        validate_password(v)
        return v


class EmpleadosView(APIView):
    """El dueño crea cuentas para sus ayudantes: solo pueden vender, atender pedidos y registrar ingresos."""
    permission_classes = [EsDuenoDelNegocio]

    def get(self, request):
        qs = Usuario.objects.filter(negocio_empleo=request.user.negocio_activo, rol=Usuario.Rol.EMPLEADO).order_by("nombre")
        return Response(EmpleadoSerializer(qs, many=True).data)

    def post(self, request):
        negocio = request.user.negocio_activo
        if Usuario.objects.filter(negocio_empleo=negocio, rol=Usuario.Rol.EMPLEADO, is_active=True).count() >= 10:
            raise ValidationError({"detalle": "Puede tener hasta 10 empleados activos."})
        s = EmpleadoSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        u = Usuario.objects.create_user(email=d["email"], password=d["password"], nombre=d["nombre"].strip(),
                                        apellido=d.get("apellido", "").strip(), telefono=d.get("telefono", ""),
                                        rol=Usuario.Rol.EMPLEADO, negocio_empleo=negocio)
        registrar(request, "CREAR_EMPLEADO", "usuario", u.pk, u.email)
        return Response(EmpleadoSerializer(u).data, status=status.HTTP_201_CREATED)


class EmpleadoDetalleView(APIView):
    permission_classes = [EsDuenoDelNegocio]

    def patch(self, request, pk):
        try:
            u = Usuario.objects.get(pk=pk, negocio_empleo=request.user.negocio_activo, rol=Usuario.Rol.EMPLEADO)
        except Usuario.DoesNotExist:
            raise ValidationError({"detalle": "Empleado no encontrado."})
        if "is_active" in request.data:
            u.is_active = bool(request.data["is_active"])
        if request.data.get("password"):
            validate_password(request.data["password"])
            u.set_password(request.data["password"])
        u.save()
        registrar(request, "EDITAR_EMPLEADO", "usuario", u.pk, f"activo={u.is_active}")
        return Response(EmpleadoSerializer(u).data)


# ------------------------------------------------------------------ verificación en dos pasos (TOTP)
EMISOR = "EmprenD"


def verificar_codigo(usuario, codigo):
    if not usuario.totp_secreto or not codigo:
        return False
    return pyotp.TOTP(usuario.totp_secreto).verify(str(codigo).strip().replace(" ", ""), valid_window=1)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dos_pasos_configurar(request):
    """Genera una clave nueva (aún no activa) y el código QR para la aplicación de autenticación."""
    u = request.user
    if u.dos_pasos:
        return Response({"activo": True})
    u.totp_secreto = pyotp.random_base32()
    u.save(update_fields=["totp_secreto"])
    uri = pyotp.TOTP(u.totp_secreto).provisioning_uri(name=u.email, issuer_name=EMISOR)
    qr = segno.make(uri, error="m").svg_data_uri(scale=5, border=2)
    return Response({"activo": False, "secreto": u.totp_secreto, "uri": uri, "qr": qr})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def dos_pasos_activar(request):
    u = request.user
    if not verificar_codigo(u, request.data.get("codigo")):
        raise ValidationError({"detalle": "El código no es correcto. Revise la hora de su celular e intente otra vez."})
    u.dos_pasos = True
    u.save(update_fields=["dos_pasos"])
    registrar(request, "ACTIVAR_2FA", "usuario", u.pk)
    return Response({"detalle": "Verificación en dos pasos activada.", "activo": True})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def dos_pasos_desactivar(request):
    u = request.user
    if not u.check_password(request.data.get("password", "")):
        raise ValidationError({"detalle": "La contraseña no es correcta."})
    if not verificar_codigo(u, request.data.get("codigo")):
        raise ValidationError({"detalle": "El código no es correcto."})
    u.dos_pasos = False
    u.totp_secreto = ""
    u.save(update_fields=["dos_pasos", "totp_secreto"])
    registrar(request, "DESACTIVAR_2FA", "usuario", u.pk)
    return Response({"detalle": "Verificación en dos pasos desactivada.", "activo": False})


# ------------------------------------------------------------------ descargar todos mis datos
def _csv(filas, columnas):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(columnas)
    for f in filas:
        w.writerow([f.get(c, "") for c in columnas])
    return "﻿" + buf.getvalue()   # BOM para que Excel lea bien las tildes


def datos_del_negocio(negocio):
    from apps.inventario.models import Categoria, MovimientoInventario, Producto
    from apps.prediccion.models import Prediccion
    from apps.ventas.models import DetalleVenta, Pedido, Transaccion, Venta
    v = lambda qs, *campos: list(qs.values(*campos))
    return {
        "negocio": v(type(negocio).objects.filter(pk=negocio.pk), "id", "nombre", "rubro", "descripcion", "direccion", "zona",
                     "ciudad", "telefono", "horario", "acepta_delivery", "creado", "codigo_referido", "meses_gratis"),
        "categorias": v(Categoria.objects.filter(negocio=negocio), "id", "nombre"),
        "productos": v(Producto.objects.filter(negocio=negocio), "id", "codigo", "nombre", "categoria__nombre", "unidad",
                       "precio_venta", "costo", "stock_actual", "stock_minimo", "unidad_compra", "activo", "publicado"),
        "ventas": v(Venta.objects.filter(negocio=negocio), "id", "fecha_hora", "total", "metodo_pago", "canal", "anulada",
                    "motivo_anulacion", "registrada_sin_conexion"),
        "detalle_ventas": v(DetalleVenta.objects.filter(venta__negocio=negocio), "venta_id", "producto__codigo", "producto__nombre",
                            "cantidad", "precio_unitario", "subtotal"),
        "movimientos": v(MovimientoInventario.objects.filter(producto__negocio=negocio), "fecha", "producto__nombre", "tipo",
                         "cantidad", "motivo"),
        "pedidos": v(Pedido.objects.filter(negocio=negocio), "id", "fecha", "estado", "tipo_entrega", "metodo_pago", "total"),
        "transacciones": v(Transaccion.objects.filter(negocio=negocio), "fecha", "tipo", "categoria", "monto", "descripcion"),
        "predicciones": v(Prediccion.objects.filter(producto__negocio=negocio), "producto__nombre", "semana_inicio",
                          "cantidad_predicha", "cantidad_sugerida", "explicacion"),
    }


@api_view(["GET"])
@permission_classes([EsDuenoDelNegocio])
def exportar_mis_datos(request):
    """Entrega un ZIP con toda la información del negocio en CSV (para Excel) y en JSON."""
    negocio = request.user.negocio_activo
    datos = datos_del_negocio(negocio)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for nombre, filas in datos.items():
            columnas = list(filas[0].keys()) if filas else ["sin_datos"]
            z.writestr(f"{nombre}.csv", _csv(filas, columnas))
        z.writestr("todos_los_datos.json", json.dumps(datos, cls=DjangoJSONEncoder, ensure_ascii=False, indent=1))
        z.writestr("LEAME.txt", (f"Datos de {negocio.nombre} exportados desde EmprenD el {timezone.localtime():%d/%m/%Y %H:%M}.\n"
                                 "Los archivos .csv se abren con Excel, LibreOffice o Google Sheets.\n"
                                 "Estos datos son suyos: puede guardarlos o llevarlos a otro sistema cuando quiera.\n"))
    registrar(request, "EXPORTAR_DATOS", "negocio", negocio.pk)
    resp = HttpResponse(buf.getvalue(), content_type="application/zip")
    resp["Content-Disposition"] = f'attachment; filename="emprend_mis_datos_{datetime.now():%Y%m%d}.zip"'
    return resp
