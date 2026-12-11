from datetime import datetime, time, timedelta
from decimal import Decimal
from io import BytesIO

from django.db.models import Avg, Count, F, Q, Sum
from django.db.models.functions import ExtractWeekDay, TruncDate, TruncMonth
from django.http import HttpResponse
from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.cuentas.models import Negocio, Prospecto, Usuario
from apps.cuentas.permissions import EsAdministrador, EsDuenoDelNegocio
from apps.inventario.models import Producto
from apps.prediccion.models import Alerta, ModeloPredictivo, Prediccion
from apps.ventas.models import DetalleVenta, Pedido, Transaccion, Venta

from .models import EventoCalendario


def f(x):
    return float(x or 0)


def inicio_dia(d):
    return timezone.make_aware(datetime.combine(d, time.min))


def variacion(actual, anterior):
    actual, anterior = f(actual), f(anterior)
    if not anterior:
        return None
    return round((actual - anterior) / anterior * 100, 1)


@api_view(["GET"])
@permission_classes([EsDuenoDelNegocio])
def panel_negocio(request):
    negocio = request.user.negocio_activo
    hoy = timezone.localdate()
    vs = Venta.objects.filter(negocio=negocio, anulada=False)
    t_hoy = vs.filter(fecha_hora__gte=inicio_dia(hoy)).aggregate(t=Sum("total"), n=Count("id"))
    t_ayer_mismo = vs.filter(fecha_hora__gte=inicio_dia(hoy - timedelta(days=7)), fecha_hora__lt=timezone.now() - timedelta(days=7)).aggregate(t=Sum("total"))
    t_7 = vs.filter(fecha_hora__gte=inicio_dia(hoy - timedelta(days=6))).aggregate(t=Sum("total"), n=Count("id"))
    t_7_ant = vs.filter(fecha_hora__gte=inicio_dia(hoy - timedelta(days=13)), fecha_hora__lt=inicio_dia(hoy - timedelta(days=6))).aggregate(t=Sum("total"))
    ini_mes = hoy.replace(day=1)
    t_mes = vs.filter(fecha_hora__gte=inicio_dia(ini_mes)).aggregate(t=Sum("total"), n=Count("id"))
    costo_mes = DetalleVenta.objects.filter(venta__in=vs.filter(fecha_hora__gte=inicio_dia(ini_mes))).aggregate(
        c=Sum(F("cantidad") * F("producto__costo")))["c"]
    egresos_mes = Transaccion.objects.filter(negocio=negocio, tipo="EGRESO", fecha__gte=ini_mes).aggregate(t=Sum("monto"))["t"]
    ingresos_extra = Transaccion.objects.filter(negocio=negocio, tipo="INGRESO", fecha__gte=ini_mes).aggregate(t=Sum("monto"))["t"]

    dias = (vs.filter(fecha_hora__gte=inicio_dia(hoy - timedelta(days=29)))
            .annotate(d=TruncDate("fecha_hora")).values("d").annotate(t=Sum("total"), n=Count("id")).order_by("d"))
    por_dia = {r["d"]: r for r in dias}
    serie_30 = [{"fecha": str(hoy - timedelta(days=29 - i)), "total": f(por_dia.get(hoy - timedelta(days=29 - i), {}).get("t")),
                 "ventas": por_dia.get(hoy - timedelta(days=29 - i), {}).get("n", 0)} for i in range(30)]

    lunes = hoy - timedelta(days=hoy.weekday())
    semanas = []
    for k in range(11, -1, -1):
        ini = lunes - timedelta(weeks=k)
        tot = vs.filter(fecha_hora__gte=inicio_dia(ini), fecha_hora__lt=inicio_dia(ini + timedelta(days=7))).aggregate(t=Sum("total"))["t"]
        semanas.append({"semana": str(ini), "total": f(tot), "parcial": k == 0})
    preds = Prediccion.objects.filter(producto__negocio=negocio, producto__activo=True)
    ult = preds.order_by("-semana_inicio").values_list("semana_inicio", flat=True).first()
    pronostico = None
    if ult:
        bs = sum(p.cantidad_predicha * float(p.producto.precio_venta) for p in preds.filter(semana_inicio=ult).select_related("producto"))
        pronostico = {"semana": str(ult), "total": round(bs, 2)}

    top = list(DetalleVenta.objects.filter(venta__negocio=negocio, venta__anulada=False, venta__fecha_hora__gte=inicio_dia(hoy - timedelta(days=29)))
               .values("producto_id", "producto__nombre", "producto__emoji").annotate(unidades=Sum("cantidad"), total=Sum("subtotal")).order_by("-total")[:6])
    cats = list(DetalleVenta.objects.filter(venta__negocio=negocio, venta__anulada=False, venta__fecha_hora__gte=inicio_dia(hoy - timedelta(days=29)))
                .values("producto__categoria__nombre").annotate(total=Sum("subtotal")).order_by("-total"))
    dsem = (vs.filter(fecha_hora__gte=inicio_dia(hoy - timedelta(days=55))).annotate(w=ExtractWeekDay("fecha_hora"))
            .values("w").annotate(t=Sum("total")).order_by("w"))
    nombres = {1: "Dom", 2: "Lun", 3: "Mar", 4: "Mié", 5: "Jue", 6: "Vie", 7: "Sáb"}
    por_dsem = {r["w"]: f(r["t"]) / 8 for r in dsem}
    dia_semana = [{"dia": nombres[w], "promedio": round(por_dsem.get(w, 0), 2)} for w in (2, 3, 4, 5, 6, 7, 1)]

    productos = Producto.objects.filter(negocio=negocio, activo=True)
    fotos = {p.id: p.imagen for p in Producto.objects.filter(id__in=[t["producto_id"] for t in top])}
    return Response({
        "negocio": {"id": negocio.id, "nombre": negocio.nombre, "rubro": negocio.get_rubro_display()},
        "kpis": {
            "ventas_hoy": f(t_hoy["t"]), "n_ventas_hoy": t_hoy["n"], "var_hoy": variacion(t_hoy["t"], t_ayer_mismo["t"]),
            "ventas_7": f(t_7["t"]), "n_ventas_7": t_7["n"], "var_7": variacion(t_7["t"], t_7_ant["t"]),
            "ventas_mes": f(t_mes["t"]), "n_ventas_mes": t_mes["n"],
            "ticket_promedio": round(f(t_mes["t"]) / t_mes["n"], 2) if t_mes["n"] else 0,
            "ganancia_bruta_mes": round(f(t_mes["t"]) - f(costo_mes), 2),
            "utilidad_mes": round(f(t_mes["t"]) - f(costo_mes) - f(egresos_mes) + f(ingresos_extra), 2),
            "egresos_mes": f(egresos_mes),
            "stock_bajo": sum(1 for p in productos if p.stock_actual <= p.stock_minimo),
            "productos": productos.count(),
            "alertas": Alerta.objects.filter(negocio=negocio, estado="PENDIENTE").exclude(tipo="PEDIDO").count(),
            "pedidos_pendientes": Pedido.objects.filter(negocio=negocio, estado__in=["PENDIENTE", "CONFIRMADO", "EN_CAMINO"]).count(),
            "valor_inventario": round(sum(float(p.costo or p.precio_venta) * p.stock_actual for p in productos), 2),
        },
        "serie_30": serie_30, "semanas": semanas, "pronostico": pronostico,
        "top_productos": [{"id": t["producto_id"], "nombre": t["producto__nombre"], "emoji": t["producto__emoji"],
                           "foto": fotos.get(t["producto_id"]),
                           "unidades": t["unidades"], "total": f(t["total"])} for t in top],
        "categorias": [{"nombre": c["producto__categoria__nombre"] or "Sin categoría", "total": f(c["total"])} for c in cats],
        "dia_semana": dia_semana,
    })


@api_view(["GET"])
@permission_classes([EsAdministrador])
def panel_admin(request):
    hoy = timezone.localdate()
    vs = Venta.objects.filter(anulada=False)
    ini_mes = hoy.replace(day=1)
    meses = (vs.filter(fecha_hora__gte=inicio_dia((hoy.replace(day=1) - timedelta(days=330)).replace(day=1)))
             .annotate(m=TruncMonth("fecha_hora")).values("m").annotate(t=Sum("total"), n=Count("id")).order_by("m"))
    por_negocio = list(Negocio.objects.annotate(
        t=Sum("ventas__total", filter=Q(ventas__anulada=False, ventas__fecha_hora__gte=inicio_dia(ini_mes))))
        .values("id", "nombre", "rubro", "t").order_by("-t"))
    roles = dict(Usuario.objects.values_list("rol").annotate(n=Count("id")).values_list("rol", "n"))
    mp = ModeloPredictivo.objects.filter(activo=True).first()
    return Response({
        "kpis": {
            "usuarios": Usuario.objects.count(), "emprendedores": roles.get("EMPRENDEDOR", 0),
            "compradores": roles.get("COMPRADOR", 0), "administradores": roles.get("ADMINISTRADOR", 0),
            "negocios_activos": Negocio.objects.filter(estado="ACTIVO").count(),
            "negocios_suspendidos": Negocio.objects.filter(estado="SUSPENDIDO").count(),
            "ventas_mes": f(vs.filter(fecha_hora__gte=inicio_dia(ini_mes)).aggregate(t=Sum("total"))["t"]),
            "n_ventas_mes": vs.filter(fecha_hora__gte=inicio_dia(ini_mes)).count(),
            "pedidos_mes": Pedido.objects.filter(fecha__gte=inicio_dia(ini_mes)).count(),
            "productos": Producto.objects.filter(activo=True).count(),
            "prospectos_nuevos": Prospecto.objects.filter(atendido=False).count(),
        },
        "meses": [{"mes": r["m"].strftime("%Y-%m") if hasattr(r["m"], "strftime") else str(r["m"])[:7], "total": f(r["t"]), "ventas": r["n"]} for r in meses],
        "por_negocio": [{"id": r["id"], "nombre": r["nombre"], "rubro": r["rubro"], "total": f(r["t"])} for r in por_negocio],
        "modelo": None if not mp else {"algoritmo": mp.algoritmo, "version": mp.version, "wape": mp.wape,
                                       "mejora_pct": mp.mejora_pct, "fecha": mp.fecha_entrenamiento},
    })


@api_view(["GET"])
@permission_classes([AllowAny])
def estadisticas_publicas(request):
    return Response({
        "negocios": Negocio.objects.filter(estado="ACTIVO").count(),
        "productos": Producto.objects.filter(activo=True, publicado=True).count(),
        "ventas": Venta.objects.filter(anulada=False).count(),
        "rubros": [{"valor": v, "nombre": n} for v, n in Negocio.Rubro.choices],
        "modelo": (lambda m: None if not m else {"algoritmo": m.algoritmo, "mejora_pct": m.mejora_pct, "wape": m.wape})(
            ModeloPredictivo.objects.filter(activo=True).first()),
    })


@api_view(["GET"])
@permission_classes([AllowAny])
def eventos(request):
    hoy = timezone.localdate()
    return Response([{"fecha": e.fecha, "nombre": e.nombre, "tipo": e.tipo}
                     for e in EventoCalendario.objects.filter(fecha__gte=hoy)[:12]])


# ------------------------------------------------------------------ reportes Excel
NEGRITA = Font(bold=True)
BORDE = Border(*(Side(style="thin", color="000000"),) * 4)


def _libro(titulo, subtitulo, cabeceras, filas, anchos):
    wb = Workbook()
    ws = wb.active
    ws.title = titulo[:30]
    ws["A1"] = titulo
    ws["A1"].font = Font(bold=True, size=14)
    ws["A2"] = subtitulo
    ws.append([])
    ws.append(cabeceras)
    for c in ws[4]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="0F2A43")
        c.border = BORDE
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    for fila in filas:
        ws.append(fila)
    for row in ws.iter_rows(min_row=5, max_row=ws.max_row):
        for c in row:
            c.border = BORDE
    for i, a in enumerate(anchos, 1):
        ws.column_dimensions[get_column_letter(i)].width = a
    ws.freeze_panes = "A5"
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _respuesta_excel(contenido, nombre):
    r = HttpResponse(contenido, content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    r["Content-Disposition"] = f'attachment; filename="{nombre}"'
    return r


@api_view(["GET"])
@permission_classes([EsDuenoDelNegocio])
def reporte_ventas_excel(request):
    negocio = request.user.negocio_activo
    try:
        desde = datetime.fromisoformat(request.query_params.get("desde")).date() if request.query_params.get("desde") else timezone.localdate().replace(day=1)
        hasta = datetime.fromisoformat(request.query_params.get("hasta")).date() if request.query_params.get("hasta") else timezone.localdate()
    except ValueError:
        raise ValidationError({"detalle": "Fecha no válida."})
    det = (DetalleVenta.objects.filter(venta__negocio=negocio, venta__fecha_hora__gte=inicio_dia(desde),
                                       venta__fecha_hora__lt=inicio_dia(hasta + timedelta(days=1)))
           .select_related("venta", "producto").order_by("venta__fecha_hora"))
    filas = [[d.venta_id, timezone.localtime(d.venta.fecha_hora).strftime("%d/%m/%Y %H:%M"), d.producto.nombre, d.cantidad,
              float(d.precio_unitario), float(d.subtotal), d.venta.get_metodo_pago_display(), d.venta.get_canal_display(),
              "Anulada" if d.venta.anulada else "Válida"] for d in det]
    validas = [x for x in filas if x[-1] == "Válida"]
    filas.append([])
    filas.append(["", "", "TOTAL", sum(x[3] for x in validas), "", round(sum(x[5] for x in validas), 2), "", "", ""])
    contenido = _libro(f"Ventas - {negocio.nombre}", f"Del {desde:%d/%m/%Y} al {hasta:%d/%m/%Y} · Generado por EmprenD",
                       ["N.° venta", "Fecha y hora", "Producto", "Cantidad", "Precio (Bs)", "Subtotal (Bs)", "Pago", "Canal", "Estado"],
                       filas, [10, 18, 30, 10, 12, 14, 12, 16, 10])
    return _respuesta_excel(contenido, f"ventas_{desde}_{hasta}.xlsx")


@api_view(["GET"])
@permission_classes([EsDuenoDelNegocio])
def reporte_inventario_excel(request):
    negocio = request.user.negocio_activo
    preds = {}
    for p in Prediccion.objects.filter(producto__negocio=negocio).order_by("producto_id", "-semana_inicio"):
        preds.setdefault(p.producto_id, p)
    filas = []
    for p in Producto.objects.filter(negocio=negocio, activo=True).select_related("categoria"):
        pr = preds.get(p.id)
        filas.append([p.codigo, p.nombre, p.categoria.nombre if p.categoria else "", float(p.precio_venta), float(p.costo),
                      p.stock_actual, p.stock_minimo, {"CRITICO": "Crítico", "BAJO": "Bajo", "NORMAL": "Normal"}[p.estado_stock],
                      round(pr.cantidad_predicha, 1) if pr else "", pr.cantidad_sugerida if pr else ""])
    contenido = _libro(f"Inventario - {negocio.nombre}", f"Al {timezone.localdate():%d/%m/%Y} · Generado por EmprenD",
                       ["Código", "Producto", "Categoría", "Precio (Bs)", "Costo (Bs)", "Stock", "Stock mínimo", "Estado",
                        "Demanda próxima semana", "Compra sugerida"], filas, [10, 30, 16, 12, 12, 10, 12, 10, 14, 14])
    return _respuesta_excel(contenido, "inventario.xlsx")
