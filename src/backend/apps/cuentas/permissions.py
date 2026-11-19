from rest_framework.permissions import BasePermission

from .models import Negocio, Usuario


class EsAdministrador(BasePermission):
    message = "Solo el administrador puede realizar esta acción."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.rol == Usuario.Rol.ADMINISTRADOR)


class EsComprador(BasePermission):
    message = "Esta acción es para cuentas de comprador."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.rol == Usuario.Rol.COMPRADOR)


class EsDuenoDelNegocio(BasePermission):
    """El usuario es emprendedor, tiene un negocio activo y el objeto pertenece a ese negocio."""
    message = "No tiene acceso a este negocio."

    def has_permission(self, request, view):
        u = request.user
        if not (u and u.is_authenticated and u.rol == Usuario.Rol.EMPRENDEDOR):
            return False
        negocio = getattr(u, "negocio", None)
        if negocio is None:
            return False
        if negocio.estado != Negocio.Estado.ACTIVO:
            self.message = "Su negocio está suspendido. Comuníquese con el administrador."
            return False
        return True

    def has_object_permission(self, request, view, obj):
        negocio = getattr(obj, "negocio", None)
        if negocio is None and hasattr(obj, "producto"):
            negocio = obj.producto.negocio
        return negocio is not None and negocio.pk == request.user.negocio.pk
