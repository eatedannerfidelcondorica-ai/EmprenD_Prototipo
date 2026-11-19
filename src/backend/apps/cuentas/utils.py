from .models import Bitacora


def ip_cliente(request):
    if request is None:
        return None
    fwd = request.META.get("HTTP_X_FORWARDED_FOR")
    return (fwd.split(",")[0].strip() if fwd else request.META.get("REMOTE_ADDR")) or None


def registrar(request, accion, entidad="", entidad_id="", detalle=""):
    usuario = getattr(request, "user", None)
    if usuario is not None and not usuario.is_authenticated:
        usuario = None
    Bitacora.objects.create(usuario=usuario, accion=accion, entidad=entidad, entidad_id=str(entidad_id or ""),
                            detalle=detalle[:1000], ip=ip_cliente(request))
