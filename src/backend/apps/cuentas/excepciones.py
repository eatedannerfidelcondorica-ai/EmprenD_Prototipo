from rest_framework.views import exception_handler

from apps.inventario.models import StockInsuficiente


def manejador_errores(exc, context):
    """Devuelve errores en un formato uniforme {"detalle": "...", "campos": {...}} sin datos internos."""
    if isinstance(exc, StockInsuficiente):
        from rest_framework.response import Response
        return Response({"detalle": str(exc)}, status=400)
    resp = exception_handler(exc, context)
    if resp is None:
        return resp
    data = resp.data
    if isinstance(data, dict):
        if "detail" in data:
            detalle = str(data["detail"])
            campos = {k: v for k, v in data.items() if k != "detail"}
        else:
            primero = next(iter(data.values()), "")
            if isinstance(primero, list) and primero:
                primero = primero[0]
            detalle = str(primero) if primero else "Datos inválidos."
            campos = data
        resp.data = {"detalle": detalle, "campos": campos}
    elif isinstance(data, list):
        resp.data = {"detalle": str(data[0]) if data else "Error.", "campos": {}}
    return resp
