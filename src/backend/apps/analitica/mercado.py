"""Comparación anónima con otros negocios y precios sugeridos (versión 1.1).

Ninguna respuesta muestra nombres ni cifras de otros negocios: solo medianas del grupo y la posición
del negocio dentro de él."""
import math
import re
import statistics
from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.cuentas.models import Negocio
from apps.cuentas.permissions import EsDuenoDelNegocio
from apps.inventario.models import Faltante, Producto
from apps.ventas.models import DetalleVenta, Venta

MIN_GRUPO = 2  # se necesitan al menos 2 negocios más para comparar sin revelar a nadie


def _indicadores(negocio_ids, desde, hasta):
    """Ventas, número de ventas y ticket promedio por negocio en un periodo."""
    filas = (Venta.objects.filter(negocio_id__in=negocio_ids, anulada=False, fecha_hora__gte=desde, fecha_hora__lt=hasta)
             .values("negocio_id").annotate(t=Sum("total"), n=Count("id")))
    res = {nid: {"ventas": 0.0, "n": 0} for nid in negocio_ids}
    for f in filas:
        res[f["negocio_id"]] = {"ventas": float(f["t"] or 0), "n": f["n"]}
    for r in res.values():
        r["ticket"] = r["ventas"] / r["n"] if r["n"] else 0.0
    return res


def _crecimiento(actual, anterior):
    return None if anterior <= 0 else (actual - anterior) / anterior * 100


def _percentil(valor, otros):
    """Porcentaje de negocios del grupo que están por debajo del valor."""
    if not otros:
        return None
    return round(sum(1 for o in otros if o < valor) / len(otros) * 100)


@api_view(["GET"])
@permission_classes([EsDuenoDelNegocio])
def comparacion(request):
    negocio = request.user.negocio_activo
    activos = Negocio.objects.filter(estado=Negocio.Estado.ACTIVO).exclude(pk=negocio.pk)
    grupo = list(activos.filter(rubro=negocio.rubro).values_list("id", flat=True))
    nombre_grupo = f"negocios de {negocio.get_rubro_display().lower()}"
    if len(grupo) < MIN_GRUPO:
        grupo = list(activos.filter(zona__iexact=negocio.zona).values_list("id", flat=True))
        nombre_grupo = f"negocios de la zona {negocio.zona}"
    if len(grupo) < MIN_GRUPO:
        grupo = list(activos.filter(ciudad__iexact=negocio.ciudad).values_list("id", flat=True))
        nombre_grupo = f"negocios de {negocio.ciudad} en EmprenD"
    if len(grupo) < MIN_GRUPO:
        return Response({"disponible": False, "grupo": nombre_grupo,
                         "detalle": "Todavía no hay suficientes negocios para comparar sin revelar los datos de nadie."})
    ahora = timezone.now()
    s1 = _indicadores([negocio.pk] + grupo, ahora - timedelta(days=7), ahora)
    s0 = _indicadores([negocio.pk] + grupo, ahora - timedelta(days=14), ahora - timedelta(days=7))
    m30 = _indicadores([negocio.pk] + grupo, ahora - timedelta(days=30), ahora)
    crec_otros = [c for c in (_crecimiento(s1[g]["ventas"], s0[g]["ventas"]) for g in grupo) if c is not None]
    mio = _crecimiento(s1[negocio.pk]["ventas"], s0[negocio.pk]["ventas"])
    tickets = [m30[g]["ticket"] for g in grupo if m30[g]["n"]]
    ventas30 = [m30[g]["ventas"] for g in grupo]
    med_crec = statistics.median(crec_otros) if crec_otros else None
    mensajes = []
    if med_crec is not None:
        mensajes.append(f"Esta semana los {nombre_grupo} vendieron "
                        f"{abs(med_crec):.0f} % {'más' if med_crec >= 0 else 'menos'} que la semana pasada (mediana del grupo).")
    if mio is not None and med_crec is not None:
        if mio > med_crec + 5:
            mensajes.append(f"Tu negocio creció {mio:.0f} %: vas mejor que la mayoría.")
        elif mio < med_crec - 5:
            mensajes.append(f"Tu negocio {'creció' if mio >= 0 else 'bajó'} {abs(mio):.0f} %: revisa tu stock y tus precios, "
                            "porque el resto del grupo va mejor.")
        else:
            mensajes.append("Tu negocio va al mismo ritmo que el grupo.")
    pos = _percentil(m30[negocio.pk]["ventas"], ventas30)
    if pos is not None:
        mensajes.append(f"En los últimos 30 días vendiste más que el {pos} % de los {nombre_grupo}.")
    return Response({
        "disponible": True, "grupo": nombre_grupo, "n_negocios": len(grupo),
        "crecimiento_semana": {"mio": None if mio is None else round(mio, 1), "mediana_grupo": None if med_crec is None else round(med_crec, 1)},
        "ticket_promedio": {"mio": round(m30[negocio.pk]["ticket"], 2), "mediana_grupo": round(statistics.median(tickets), 2) if tickets else None},
        "posicion_ventas_30d": pos,
        "mensajes": mensajes,
    })


# ------------------------------------------------------------------ precios sugeridos
_PALABRAS_VACIAS = {"de", "del", "la", "el", "con", "y", "en", "para", "x", "cm", "m", "un", "una"}


def _tokens(nombre):
    return {t for t in re.findall(r"[a-záéíóúñ0-9]+", nombre.lower()) if t not in _PALABRAS_VACIAS and len(t) > 1}


def _parecido(a, b):
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def _redondear(precio):
    """Precios redondos como se usan en el mercado: múltiplos de 0,50 (o de 1 desde Bs 20)."""
    paso = 1.0 if precio >= 20 else 0.5
    return round(round(precio / paso) * paso, 2)


def sugerir_precios(negocio, hoy=None):
    ahora = hoy or timezone.now()
    hace4, hace8 = ahora - timedelta(weeks=4), ahora - timedelta(weeks=8)
    productos = list(Producto.objects.filter(negocio=negocio, activo=True))
    ventas = DetalleVenta.objects.filter(venta__negocio=negocio, venta__anulada=False)
    v4 = dict(ventas.filter(venta__fecha_hora__gte=hace4).values_list("producto").annotate(u=Sum("cantidad")).values_list("producto", "u"))
    v8 = dict(ventas.filter(venta__fecha_hora__gte=hace8, venta__fecha_hora__lt=hace4).values_list("producto")
              .annotate(u=Sum("cantidad")).values_list("producto", "u"))
    faltas = dict(Faltante.objects.filter(producto__negocio=negocio, fecha__gte=hace4.date()).values_list("producto")
                  .annotate(n=Count("id")).values_list("producto", "n"))
    # precios de productos parecidos en otros negocios del mismo rubro (solo se usa la mediana)
    otros = list(Producto.objects.filter(activo=True, negocio__rubro=negocio.rubro, negocio__estado=Negocio.Estado.ACTIVO)
                 .exclude(negocio=negocio).values_list("nombre", "precio_venta"))
    otros_tok = [(_tokens(n), float(p)) for n, p in otros]
    filas = []
    for p in productos:
        precio, costo = float(p.precio_venta), float(p.costo)
        margen = (precio - costo) / precio if precio else 0
        u4, u8 = v4.get(p.id, 0), v8.get(p.id, 0)
        semanas_stock = p.stock_actual / (u4 / 4) if u4 else None
        tk = _tokens(p.nombre)
        parecidos = [pr for t, pr in otros_tok if _parecido(tk, t) >= 0.5 and 0.3 <= pr / max(precio, 0.01) <= 3]
        ref = statistics.median(parecidos) if len(parecidos) >= 2 else None
        sugerido, motivo = precio, "Mantener: la demanda y el margen están equilibrados."
        crece = u8 > 0 and u4 > u8 * 1.15
        if (faltas.get(p.id, 0) >= 2 or (crece and p.stock_actual <= p.stock_minimo)) and margen < 0.45:
            sugerido = precio * 1.08
            motivo = "Subir un poco: se agota seguido y la demanda va en aumento; los clientes lo compran igual."
        elif crece and margen < 0.30:
            sugerido = precio * 1.05
            motivo = "Subir un poco: la demanda viene creciendo y el margen es bajo."
        elif u4 == 0 and p.stock_actual > 0 and margen > 0.20:
            sugerido = max(precio * 0.90, costo * 1.10)
            motivo = "Bajar o hacer promoción: no se vendió en 4 semanas y tiene mercadería parada."
        elif semanas_stock is not None and semanas_stock > 12 and margen > 0.25:
            sugerido = max(precio * 0.93, costo * 1.10)
            motivo = f"Bajar un poco: con el ritmo actual el stock dura unas {semanas_stock:.0f} semanas."
        if ref is not None:
            if sugerido > precio and sugerido > ref * 1.10:
                sugerido = max(precio, ref * 1.10)
                motivo += " Se limitó porque en otros negocios parecidos se vende más barato."
            elif sugerido == precio and precio < ref * 0.85 and margen < 0.35:
                sugerido = precio + (ref * 0.95 - precio) / 2
                motivo = "Subir: en otros negocios del rubro un producto parecido se vende más caro."
        sugerido = _redondear(sugerido)
        if sugerido < costo:
            sugerido = _redondear(costo * 1.10)
        filas.append({
            "producto_id": p.id, "nombre": p.nombre, "emoji": p.emoji, "foto": p.imagen,
            "precio_actual": round(precio, 2), "costo": round(costo, 2), "margen_pct": round(margen * 100, 1),
            "ventas_4_semanas": u4, "precio_sugerido": sugerido, "cambio_pct": round((sugerido - precio) / precio * 100, 1) if precio else 0,
            "precio_referencia_mercado": round(ref, 2) if ref else None, "motivo": motivo,
        })
    filas.sort(key=lambda f: -abs(f["cambio_pct"]))
    return filas


@api_view(["GET"])
@permission_classes([EsDuenoDelNegocio])
def precios_sugeridos(request):
    return Response({"productos": sugerir_precios(request.user.negocio_activo),
                     "nota": "Son sugerencias calculadas con sus ventas, faltantes, margen y precios de negocios parecidos. "
                             "La decisión final es suya."})


@api_view(["POST"])
@permission_classes([EsDuenoDelNegocio])
def aplicar_precio(request):
    """Aplica el precio sugerido a un producto (el dueño confirma desde la pantalla)."""
    from rest_framework.exceptions import ValidationError
    from apps.cuentas.utils import registrar
    try:
        p = Producto.objects.get(pk=request.data.get("producto_id"), negocio=request.user.negocio_activo)
        nuevo = Decimal(str(request.data.get("precio")))
    except Exception:
        raise ValidationError({"detalle": "Datos no válidos."})
    if nuevo <= 0:
        raise ValidationError({"detalle": "El precio debe ser mayor a cero."})
    anterior = p.precio_venta
    p.precio_venta = nuevo
    p.save(update_fields=["precio_venta"])
    registrar(request, "APLICAR_PRECIO_SUGERIDO", "producto", p.pk, f"{anterior} -> {nuevo}")
    return Response({"detalle": f"Nuevo precio de {p.nombre}: Bs {nuevo}."})
