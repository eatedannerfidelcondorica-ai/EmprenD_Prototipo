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
        propio = request.user.negocio_activo
        return negocio is not None and propio is not None and negocio.pk == propio.pk


class EsPersonalDelNegocio(EsDuenoDelNegocio):
    """Dueño o empleado activo del negocio. El empleado solo puede consultar, salvo en las vistas
    que declaran `escritura_empleado = True` (ventas, pedidos y movimientos)."""

    def has_permission(self, request, view):
        u = request.user
        if u and u.is_authenticated and u.rol == Usuario.Rol.EMPLEADO:
            negocio = u.negocio_empleo
            if negocio is None or negocio.estado != Negocio.Estado.ACTIVO:
                self.message = "El negocio no está activo."
                return False
            if request.method in ("GET", "HEAD", "OPTIONS"):
                return True
            if getattr(view, "escritura_empleado", False):
                return True
            self.message = "Su cuenta de empleado no tiene permiso para esta acción."
            return False
        return super().has_permission(request, view)


def negocio_de(user):
    """Negocio con el que trabaja el usuario (propio o de su empleador)."""
    return user.negocio_activo
