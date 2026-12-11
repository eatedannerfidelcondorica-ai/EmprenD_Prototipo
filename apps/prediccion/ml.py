"""
Componente de Machine Learning de EmprenD.

Sigue las fases de CRISP-DM:
  1. Prepara la demanda semanal de cada producto a partir de las ventas registradas.
  2. Construye variables de rezago, medias móviles y calendario (sin usar datos del futuro).
  3. Compara un modelo de referencia (promedio móvil de 4 semanas), Random Forest y XGBoost
     con validación temporal: las últimas semanas se reservan como periodo de prueba.
  4. Publica el mejor modelo solo si reduce el WAPE al menos 15 % frente a la referencia.
  5. Genera la predicción de la próxima semana, su rango y la cantidad sugerida de compra.
"""
import math
from datetime import date, timedelta

import joblib
import numpy as np
import pandas as pd
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import TimeSeriesSplit

try:
    from xgboost import XGBRegressor
    HAY_XGBOOST = True
except Exception:  # pragma: no cover
    HAY_XGBOOST = False

SEMANAS_PRUEBA = 8
MIN_SEMANAS_HISTORIAL = 8
UMBRAL_MEJORA = 0.15          # criterio de éxito técnico: 15 % menos WAPE que la referencia
FACTOR_SERVICIO = 1.65        # nivel de servicio aproximado de 95 %
Z_INTERVALO = 1.28            # intervalo de 80 %

VARIABLES = ["lag_1", "lag_2", "lag_3", "lag_4", "media_4", "media_8", "desv_4", "tendencia",
             "media_producto", "semana_sin", "semana_cos", "mes", "eventos", "dias_pago", "pago_lag_1", "pago_lag_2", "pago_lag_3", "pago_lag_4", "precio", "rubro"]


# ------------------------------------------------------------------ utilidades de fechas
def lunes(d):
    return d - timedelta(days=d.weekday())


def ultima_semana_completa(hoy=None):
    hoy = hoy or timezone.localdate()
    return lunes(hoy) - timedelta(days=7)


# ------------------------------------------------------------------ preparación de datos
def cargar_demanda_semanal(hasta_semana=None):
    """Devuelve un DataFrame producto/semana/cantidad con semanas sin venta completadas con cero."""
    from apps.analitica.models import EventoCalendario
    from apps.inventario.models import Producto
    from apps.ventas.models import DetalleVenta

    hasta_semana = hasta_semana or ultima_semana_completa()
    filas = DetalleVenta.objects.filter(venta__anulada=False, producto__activo=True).values_list(
        "producto_id", "venta__fecha_hora", "cantidad", "precio_unitario")
    if not filas:
        return pd.DataFrame(), {}
    df = pd.DataFrame(list(filas), columns=["producto_id", "fecha_hora", "cantidad", "precio"])
    df["fecha_hora"] = pd.to_datetime(df["fecha_hora"], utc=True).dt.tz_convert(settings.TIME_ZONE)
    df["semana"] = (df["fecha_hora"].dt.normalize() - pd.to_timedelta(df["fecha_hora"].dt.weekday, unit="D")).dt.date
    df["precio"] = df["precio"].astype(float)
    df = df[df["semana"] <= hasta_semana]
    agg = df.groupby(["producto_id", "semana"]).agg(cantidad=("cantidad", "sum"), precio=("precio", "mean")).reset_index()

    info = {p.id: p for p in Producto.objects.filter(id__in=agg["producto_id"].unique()).select_related("negocio")}
    rubros = {r: i for i, r in enumerate(sorted({p.negocio.rubro for p in info.values()}))}
    eventos = pd.Series(1, index=pd.to_datetime(list(EventoCalendario.objects.values_list("fecha", flat=True))))
    ev_semana = {}
    ev_nombres = {}
    if len(eventos):
        idx = eventos.index
        lunes_ev = (idx - pd.to_timedelta(idx.weekday, unit="D")).date
        for l in lunes_ev:
            ev_semana[l] = ev_semana.get(l, 0) + 1
    for f, nombre in EventoCalendario.objects.values_list("fecha", "nombre"):
        ev_nombres.setdefault(lunes(f), [])
        if nombre not in ev_nombres[lunes(f)]:
            ev_nombres[lunes(f)].append(nombre)

    bloques = []
    for pid, g in agg.groupby("producto_id"):
        semanas = pd.date_range(g["semana"].min(), hasta_semana, freq="7D").date
        g = g.set_index("semana").reindex(semanas)
        g["cantidad"] = g["cantidad"].fillna(0)
        g["precio"] = g["precio"].ffill().bfill().fillna(float(info[pid].precio_venta))
        g["producto_id"] = pid
        g["rubro"] = rubros[info[pid].negocio.rubro]
        g.index.name = "semana"
        bloques.append(g.reset_index())
    data = pd.concat(bloques, ignore_index=True)
    data["eventos"] = data["semana"].map(lambda s: ev_semana.get(s, 0))
    return data, {"productos": info, "ev_semana": ev_semana, "rubros": rubros, "ev_nombres": ev_nombres}


def construir_variables(data):
    """Variables calculadas solo con información anterior a cada semana (sin fuga de datos)."""
    data = data.sort_values(["producto_id", "semana"]).copy()
    g = data.groupby("producto_id")["cantidad"]
    for k in (1, 2, 3, 4):
        data[f"lag_{k}"] = g.shift(k)
    previo = g.shift(1)
    data["media_4"] = previo.groupby(data["producto_id"]).transform(lambda s: s.rolling(4, min_periods=4).mean())
    data["media_8"] = previo.groupby(data["producto_id"]).transform(lambda s: s.rolling(8, min_periods=4).mean())
    data["desv_4"] = previo.groupby(data["producto_id"]).transform(lambda s: s.rolling(4, min_periods=4).std())
    data["media_producto"] = previo.groupby(data["producto_id"]).transform(lambda s: s.expanding(min_periods=1).mean())
    data["tendencia"] = data["media_4"] - data["media_8"]
    sem = pd.to_datetime(data["semana"])
    woy = sem.dt.isocalendar().week.astype(int)
    data["semana_sin"] = np.sin(2 * np.pi * woy / 52.0)
    data["semana_cos"] = np.cos(2 * np.pi * woy / 52.0)
    data["mes"] = sem.dt.month
    data["dias_pago"] = data["semana"].map(dias_pago)
    for k in (1, 2, 3, 4):  # permite interpretar si los rezagos fueron semanas de pago
        data[f"pago_lag_{k}"] = data["semana"].map(lambda s, k=k: dias_pago(s - timedelta(days=7 * k)))
    return data


def dias_pago(semana):
    """Cantidad de días de la semana que caen entre el 1 y el 5 del mes (cobro de sueldos)."""
    return sum(1 for k in range(7) if (semana + timedelta(days=k)).day <= 5)


# ------------------------------------------------------------------ métricas
def metricas(y, p):
    y = np.asarray(y, float)
    p = np.asarray(p, float)
    e = y - p
    mae = float(np.mean(np.abs(e)))
    rmse = float(np.sqrt(np.mean(e ** 2)))
    nz = y > 0
    mape = float(np.mean(np.abs(e[nz] / y[nz])) * 100) if nz.any() else None
    wape = float(np.sum(np.abs(e)) / max(np.sum(np.abs(y)), 1e-9) * 100)
    return {"mae": round(mae, 3), "rmse": round(rmse, 3), "mape": round(mape, 2) if mape is not None else None,
            "wape": round(wape, 2)}


# ------------------------------------------------------------------ modelos candidatos
def candidatos():
    cands = {
        "RANDOM_FOREST": [
            RandomForestRegressor(n_estimators=400, min_samples_leaf=3, max_features=0.5, random_state=42, n_jobs=-1),
            RandomForestRegressor(n_estimators=400, min_samples_leaf=5, max_features=0.7, random_state=42, n_jobs=-1),
        ],
    }
    if HAY_XGBOOST:
        cands["XGBOOST"] = [
            XGBRegressor(n_estimators=500, learning_rate=0.03, max_depth=3, subsample=0.8, colsample_bytree=0.8,
                         random_state=42, n_jobs=2, verbosity=0),
            XGBRegressor(n_estimators=400, learning_rate=0.05, max_depth=4, subsample=0.8, colsample_bytree=0.8,
                         random_state=42, n_jobs=2, verbosity=0),
        ]
    return cands


def ajustar(modelo, X, y):
    modelo.fit(X, np.log1p(y))
    return modelo


def predecir_con(modelo, X):
    return np.clip(np.expm1(modelo.predict(X)), 0, None)


def elegir_hiperparametros(opciones, X, y, semanas):
    """Validación temporal con origen móvil sobre el periodo de entrenamiento."""
    if len(opciones) == 1:
        return opciones[0]
    orden = np.argsort(semanas)
    X, y = X.iloc[orden], y.iloc[orden]
    tss = TimeSeriesSplit(n_splits=3)
    mejor, mejor_err = opciones[0], float("inf")
    for op in opciones:
        errs = []
        for tr, va in tss.split(X):
            m = ajustar(clonar(op), X.iloc[tr], y.iloc[tr])
            errs.append(np.sqrt(np.mean((y.iloc[va].values - predecir_con(m, X.iloc[va])) ** 2)))
        if np.mean(errs) < mejor_err:
            mejor, mejor_err = op, np.mean(errs)
    return clonar(mejor)


def clonar(m):
    from sklearn.base import clone
    return clone(m)


# ------------------------------------------------------------------ entrenamiento
def entrenar(guardar=True):
    from .models import ModeloPredictivo

    data, ctx = cargar_demanda_semanal()
    if data.empty:
        raise ValueError("No hay ventas registradas para entrenar el modelo.")
    data = construir_variables(data)
    utiles = data.dropna(subset=["lag_4", "media_4", "media_8", "desv_4"]).copy()
    semanas = sorted(utiles["semana"].unique())
    if len(semanas) < SEMANAS_PRUEBA + 8:
        raise ValueError("Se necesitan al menos 16 semanas de historial para entrenar y evaluar el modelo.")
    corte = semanas[-SEMANAS_PRUEBA]
    train = utiles[utiles["semana"] < corte]
    test = utiles[utiles["semana"] >= corte]
    Xtr, ytr, Xte, yte = train[VARIABLES], train["cantidad"], test[VARIABLES], test["cantidad"]

    resultados = []
    base = metricas(yte, test["media_4"])
    resultados.append({"algoritmo": "PROMEDIO_MOVIL", "nombre": "Promedio móvil de 4 semanas (referencia)", **base})
    entrenados = {}
    for nombre, opciones in candidatos().items():
        m = elegir_hiperparametros(opciones, Xtr, ytr, train["semana"].values)
        ajustar(m, Xtr, ytr)
        pred = predecir_con(m, Xte)
        met = metricas(yte, pred)
        resultados.append({"algoritmo": nombre, "nombre": "Random Forest" if nombre == "RANDOM_FOREST" else "XGBoost", **met})
        entrenados[nombre] = (m, pred)

    ml = [r for r in resultados if r["algoritmo"] != "PROMEDIO_MOVIL"]
    mejor = min(ml, key=lambda r: r["wape"]) if ml else resultados[0]
    mejora = (base["wape"] - mejor["wape"]) / base["wape"] if base["wape"] else 0
    publicar = mejor if mejora >= UMBRAL_MEJORA else resultados[0]

    # residuos por producto en el periodo de prueba para intervalos e inventario de seguridad
    if publicar["algoritmo"] == "PROMEDIO_MOVIL":
        pred_test = test["media_4"].values
    else:
        pred_test = entrenados[publicar["algoritmo"]][1]
    res = pd.DataFrame({"producto_id": test["producto_id"].values, "e": test["cantidad"].values - pred_test})
    sigma = res.groupby("producto_id")["e"].std().fillna(publicar["rmse"]).to_dict()

    final = None
    importancia = []
    if publicar["algoritmo"] != "PROMEDIO_MOVIL":
        final = clonar(entrenados[publicar["algoritmo"]][0])
        ajustar(final, utiles[VARIABLES], utiles["cantidad"])
        imp = getattr(final, "feature_importances_", None)
        if imp is not None:
            total = float(np.sum(imp)) or 1.0
            importancia = sorted([{"variable": v, "importancia": round(float(i) / total * 100, 1)} for v, i in zip(VARIABLES, imp)],
                                 key=lambda x: -x["importancia"])

    if not guardar:
        return {"resultados": resultados, "publicado": publicar, "mejora": mejora}

    with transaction.atomic():
        version = (ModeloPredictivo.objects.order_by("-version").values_list("version", flat=True).first() or 0) + 1
        ModeloPredictivo.objects.filter(activo=True).update(activo=False)
        mp = ModeloPredictivo.objects.create(
            algoritmo=publicar["algoritmo"], version=version, mae=publicar["mae"], rmse=publicar["rmse"],
            mape=publicar["mape"], wape=publicar["wape"], wape_referencia=base["wape"],
            mejora_pct=round(mejora * 100, 1), n_productos=int(utiles["producto_id"].nunique()),
            n_registros=int(len(utiles)), semanas_prueba=SEMANAS_PRUEBA, comparativa=resultados,
            importancia_variables=importancia, activo=True)
        settings.MODELOS_DIR.mkdir(parents=True, exist_ok=True)
        ruta = settings.MODELOS_DIR / f"modelo_v{version}_{publicar['algoritmo'].lower()}.joblib"
        joblib.dump({"modelo": final, "algoritmo": publicar["algoritmo"], "variables": VARIABLES,
                     "sigma": sigma, "rmse": publicar["rmse"]}, ruta)
        mp.archivo = str(ruta.relative_to(settings.MEDIA_ROOT))
        mp.save(update_fields=["archivo"])
    return mp


# ------------------------------------------------------------------ predicción
def calcular_cantidad_sugerida(prediccion, seguridad, stock_actual, unidad_compra=1):
    """Cantidad a comprar para cubrir la demanda estimada más el inventario de seguridad."""
    if prediccion is None:
        return 0
    sugerida = prediccion + seguridad - stock_actual
    if sugerida <= 0:
        return 0
    if unidad_compra > 1:
        return int(math.ceil(sugerida / unidad_compra) * unidad_compra)
    return int(math.ceil(sugerida))


def cargar_modelo_activo():
    from .models import ModeloPredictivo
    mp = ModeloPredictivo.objects.filter(activo=True).first()
    if mp is None:
        return None, None
    try:
        paquete = joblib.load(settings.MEDIA_ROOT / mp.archivo)
    except Exception:
        return mp, None
    return mp, paquete


def _fila_siguiente(hist, semana, ctx, pid):
    """Construye las variables de la semana `semana` a partir del historial `hist` (lista de cantidades)."""
    h = list(hist)
    s = pd.Series(h, dtype=float)
    woy = pd.Timestamp(semana).isocalendar().week
    prod = ctx["productos"][pid]
    return {
        "lag_1": h[-1], "lag_2": h[-2], "lag_3": h[-3], "lag_4": h[-4],
        "media_4": float(s.iloc[-4:].mean()), "media_8": float(s.iloc[-8:].mean()), "desv_4": float(s.iloc[-4:].std()),
        "tendencia": float(s.iloc[-4:].mean() - s.iloc[-8:].mean()), "media_producto": float(s.mean()),
        "semana_sin": math.sin(2 * math.pi * woy / 52.0), "semana_cos": math.cos(2 * math.pi * woy / 52.0),
        "mes": semana.month, "eventos": ctx["ev_semana"].get(semana, 0), "dias_pago": dias_pago(semana),
        **{f"pago_lag_{k}": dias_pago(semana - timedelta(days=7 * k)) for k in (1, 2, 3, 4)},
        "precio": float(prod.precio_venta),
        "rubro": ctx["rubros"].get(prod.negocio.rubro, 0),
    }


def generar_predicciones(negocio=None, hoy=None):
    """Predice la demanda de la próxima semana para cada producto y crea alertas de reposición."""
    from apps.inventario.models import Producto
    from .models import Alerta, Prediccion

    mp, paquete = cargar_modelo_activo()
    if mp is None:
        raise ValueError("No hay un modelo activo. Entrene el modelo primero.")
    ultima = ultima_semana_completa(hoy)
    objetivo = ultima + timedelta(days=14)          # semana siguiente a la actual
    data, ctx = cargar_demanda_semanal(ultima)
    if data.empty:
        return 0
    sigma = (paquete or {}).get("sigma", {})
    rmse = mp.rmse or 1.0
    creadas = 0
    productos = Producto.objects.filter(activo=True).select_related("negocio")
    if negocio is not None:
        productos = productos.filter(negocio=negocio)
    series = {pid: g.sort_values("semana")["cantidad"].tolist() for pid, g in data.groupby("producto_id")}
    media_global = max(float(data["cantidad"].mean()), 1e-6)
    for prod in productos:
        hist = series.get(prod.id)
        if not hist or len(hist) < MIN_SEMANAS_HISTORIAL:
            if _predecir_por_similares(prod, hist or [], series, objetivo, mp, ctx):
                creadas += 1
            continue
        h = list(hist)
        semana = ultima + timedelta(days=7)
        for _ in range(2):  # semana actual y luego la próxima (predicción recursiva)
            if paquete and paquete.get("modelo") is not None:
                fila = pd.DataFrame([_fila_siguiente(h, semana, ctx, prod.id)])[VARIABLES]
                valor = float(predecir_con(paquete["modelo"], fila)[0])
            else:
                valor = float(np.mean(h[-4:]))
            h.append(valor)
            semana += timedelta(days=7)
        pred = h[-1]
        nivel = max(np.mean(hist[-8:]), 1e-6)
        s = float(sigma.get(prod.id, rmse * nivel / media_global))
        s = max(s, 0.5)
        seguridad = int(math.ceil(FACTOR_SERVICIO * s))
        sugerida = calcular_cantidad_sugerida(pred, seguridad, prod.stock_actual, prod.unidad_compra)
        Prediccion.objects.update_or_create(
            producto=prod, semana_inicio=objetivo,
            defaults={"modelo": mp, "cantidad_predicha": round(pred, 2),
                      "limite_inferior": round(max(0.0, pred - Z_INTERVALO * s), 2),
                      "limite_superior": round(pred + Z_INTERVALO * s, 2),
                      "inventario_seguridad": seguridad, "cantidad_sugerida": sugerida,
                      "explicacion": explicar(prod, hist, pred, objetivo, ctx), "metodo": "MODELO"})
        Alerta.objects.filter(producto=prod, tipo=Alerta.Tipo.REPOSICION, estado=Alerta.Estado.PENDIENTE).update(estado=Alerta.Estado.EXPIRADA)
        if sugerida > 0:
            Alerta.objects.create(
                negocio=prod.negocio, producto=prod, tipo=Alerta.Tipo.REPOSICION, cantidad_sugerida=sugerida,
                mensaje=(f"Para la semana del {objetivo:%d/%m} se estiman {pred:.0f} {prod.unidad} de {prod.nombre}; "
                         f"tiene {prod.stock_actual}. Se sugiere comprar {sugerida}."))
        creadas += 1
    return creadas


# ------------------------------------------------------------------ explicación de la predicción
def _lista(items):
    items = [i for i in items if i]
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " y " + items[-1]


def explicar(prod, hist, pred, objetivo, ctx):
    """Frase corta y en lenguaje simple que explica por qué el modelo espera esa demanda."""
    base = float(np.mean(hist[-8:])) if hist else 0.0
    m4 = float(np.mean(hist[-4:])) if len(hist) >= 4 else base
    eventos = (ctx.get("ev_nombres") or {}).get(objetivo, [])
    causas, contra = [], []
    sube = pred >= base
    impulso = causas if sube else contra
    if eventos:
        impulso.append("se acerca " + _lista(eventos[:2]))
    if dias_pago(objetivo) >= 3:
        impulso.append("es semana de cobro de sueldos")
    if base > 0 and m4 > base * 1.15:
        (causas if sube else contra).append("sus ventas vienen subiendo")
    elif base > 0 and m4 < base * 0.85:
        (contra if sube else causas).append("sus ventas vienen bajando")
    unidad = prod.unidad or "u."
    if base < 0.3:
        texto = f"Se esperan unas {pred:.0f} {unidad}; casi no tuvo ventas en las últimas semanas"
    else:
        dif = (pred - base) / base * 100
        if dif >= 10:
            texto = f"Subirá cerca de {dif:.0f} % frente a su promedio de {base:.0f} por semana"
        elif dif <= -10:
            texto = f"Bajará cerca de {abs(dif):.0f} % frente a su promedio de {base:.0f} por semana"
        else:
            texto = f"Se mantendrá cerca de su promedio de {base:.0f} por semana"
    if causas:
        texto += " porque " + _lista(causas)
    if contra and not causas:
        texto += " aunque " + _lista(contra)
    elif contra:
        texto += ", aunque " + _lista(contra)
    return (texto + ".")[:300]


# ------------------------------------------------------------------ productos nuevos o con poco historial
def productos_similares(prod, series, maximo=8):
    """Busca productos con historial suficiente que se parezcan al producto nuevo:
    primero de la misma categoría del negocio; si no hay, del mismo rubro con precio parecido."""
    from apps.inventario.models import Producto
    con_hist = [pid for pid, h in series.items() if len(h) >= MIN_SEMANAS_HISTORIAL and pid != prod.id]
    if not con_hist:
        return [], ""
    qs = Producto.objects.filter(id__in=con_hist, activo=True)
    if prod.categoria_id:
        misma_cat = list(qs.filter(negocio=prod.negocio, categoria_id=prod.categoria_id))
        if misma_cat:
            return misma_cat[:maximo], f"la categoría {prod.categoria.nombre}"
    precio = float(prod.precio_venta) or 1.0
    rubro = [p for p in qs.filter(negocio__rubro=prod.negocio.rubro).select_related("negocio")
             if 0.5 <= float(p.precio_venta) / precio <= 2.0]
    rubro.sort(key=lambda p: abs(math.log(max(float(p.precio_venta), 0.01) / precio)))
    return rubro[:maximo], f"negocios de {prod.negocio.get_rubro_display().lower()}"


def _predecir_por_similares(prod, hist, series, objetivo, mp, ctx):
    from .models import Alerta, Prediccion
    similares, grupo = productos_similares(prod, series)
    if not similares:
        return False
    precio = float(prod.precio_venta) or 1.0
    niveles = []
    for p in similares:
        h = series[p.id]
        nivel = float(np.mean(h[-4:]))
        ajuste = (float(p.precio_venta) / precio) ** 0.5   # un producto más caro suele venderse menos
        niveles.append(nivel * min(max(ajuste, 0.5), 2.0))
    est = float(np.median(niveles))
    if len(hist) >= 2:
        est = 0.5 * est + 0.5 * float(np.mean(hist))      # combina con las pocas semanas propias
    s = max(est * 0.6, 1.0)
    seguridad = int(math.ceil(FACTOR_SERVICIO * s))
    sugerida = calcular_cantidad_sugerida(est, seguridad, prod.stock_actual, prod.unidad_compra)
    n = len(similares)
    texto = (f"Producto con poco historial ({len(hist)} semana(s)): se estimó con {n} producto(s) parecido(s) de {grupo}. "
             "La estimación mejorará cuando tenga más ventas.")
    Prediccion.objects.update_or_create(
        producto=prod, semana_inicio=objetivo,
        defaults={"modelo": mp, "cantidad_predicha": round(est, 2), "limite_inferior": round(max(0.0, est - Z_INTERVALO * s), 2),
                  "limite_superior": round(est + Z_INTERVALO * s, 2), "inventario_seguridad": seguridad,
                  "cantidad_sugerida": sugerida, "explicacion": texto[:300], "metodo": "SIMILARES"})
    Alerta.objects.filter(producto=prod, tipo=Alerta.Tipo.REPOSICION, estado=Alerta.Estado.PENDIENTE).update(estado=Alerta.Estado.EXPIRADA)
    if sugerida > 0:
        Alerta.objects.create(
            negocio=prod.negocio, producto=prod, tipo=Alerta.Tipo.REPOSICION, cantidad_sugerida=sugerida,
            mensaje=(f"{prod.nombre} es un producto nuevo: según productos parecidos se estiman {est:.0f} {prod.unidad} "
                     f"para la semana del {objetivo:%d/%m}; tiene {prod.stock_actual}. Se sugiere comprar {sugerida}."))
    return True


def serie_producto(producto, semanas=26):
    """Historial semanal reciente de un producto para los gráficos."""
    data, _ = cargar_demanda_semanal()
    if data.empty:
        return []
    g = data[data["producto_id"] == producto.id].sort_values("semana").tail(semanas)
    return [{"semana": str(r.semana), "cantidad": float(r.cantidad)} for r in g.itertuples()]
