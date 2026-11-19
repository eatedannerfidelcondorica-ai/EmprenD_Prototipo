from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Bitacora, Negocio, Prospecto, Resena, Usuario

admin.site.site_header = "EmprenD · Administración completa"
admin.site.site_title = "EmprenD admin"
admin.site.index_title = "Todas las tablas del sistema"


@admin.register(Usuario)
class UsuarioAdmin(UserAdmin):
    ordering = ("-date_joined",)
    list_display = ("email", "nombre", "apellido", "rol", "telefono", "is_active", "last_login", "date_joined")
    list_filter = ("rol", "is_active", "is_staff")
    search_fields = ("email", "nombre", "apellido", "telefono")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Datos personales", {"fields": ("nombre", "apellido", "telefono", "foto")}),
        ("Rol y permisos", {"fields": ("rol", "is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Fechas", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("email", "nombre", "apellido", "rol", "password1", "password2")}),)


@admin.register(Negocio)
class NegocioAdmin(admin.ModelAdmin):
    list_display = ("nombre", "rubro", "propietario", "zona", "telefono", "estado", "creado")
    list_filter = ("rubro", "estado", "zona")
    search_fields = ("nombre", "propietario__email", "propietario__nombre")
    list_editable = ("estado",)


@admin.register(Resena)
class ResenaAdmin(admin.ModelAdmin):
    list_display = ("negocio", "comprador", "calificacion", "fecha")
    list_filter = ("calificacion",)


@admin.register(Bitacora)
class BitacoraAdmin(admin.ModelAdmin):
    list_display = ("fecha", "usuario", "accion", "detalle")
    search_fields = ("accion", "detalle", "usuario__email")
    list_filter = ("accion",)


@admin.register(Prospecto)
class ProspectoAdmin(admin.ModelAdmin):
    list_display = ("nombre", "nombre_negocio", "correo", "telefono", "fecha")
