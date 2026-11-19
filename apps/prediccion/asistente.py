"""
Asistente de negocio: resume los indicadores y las predicciones en recomendaciones en lenguaje sencillo.
Si se configura GEMINI_API_KEY en el servidor, el texto lo redacta Gemini; si no, se genera con reglas locales.
La clave nunca se envía al navegador.
"""
import json
import urllib.request

from django.conf import settings


def _local(ctx):
    r = []
    if not ctx["top"] and not ctx["predicciones"]:
        return ["Registre sus productos y anote cada venta en EmprenD: así el sistema conocerá su negocio.",
                "Con al menos 8 semanas de ventas, el modelo de Machine Learning empezará a estimar la demanda de cada producto.",
                "Defina un stock mínimo para cada producto y recibirá una alerta antes de quedarse sin mercadería."]
    v = ctx["ventas"]
    if v["semana_actual"] and v["semana_anterior"]:
        cambio = (v["semana_actual"] - v["semana_anterior"]) / v["semana_anterior"] * 100
        if cambio >= 5:
            r.append(f"Sus ventas de los últimos 7 días suben {cambio:.0f} % frente a los 7 días anteriores. Aproveche el buen momento asegurando el stock de sus productos estrella.")
        elif cambio <= -5 and ctx.get("semana_pago_anterior"):
            r.append(f"Sus ventas de los últimos 7 días bajan {abs(cambio):.0f} % frente a los 7 días anteriores. Es un comportamiento esperado después de la semana de cobro de sueldos (días 1 al 5 del mes); el modelo ya considera este patrón en sus predicciones.")
        elif cambio <= -5:
            r.append(f"Sus ventas de los últimos 7 días bajan {abs(cambio):.0f} % frente a los 7 días anteriores. Revise precios y considere una promoción en sus productos de mayor rotación.")
        else:
            r.append("Sus ventas se mantienen estables respecto a la semana anterior.")
    if ctx["top"]:
        nombres = ", ".join(t["nombre"] for t in ctx["top"][:3])
        r.append(f"Sus productos más vendidos del mes son {nombres}. Evite quedarse sin ellos: son los que más ingresos generan.")
    urg = [p for p in ctx["predicciones"] if p["sugerida"] > 0]
    if urg:
        lista = "; ".join(f"{p['nombre']} ({p['sugerida']} {p['unidad']})" for p in urg[:4])
        r.append(f"Según el modelo de Machine Learning, para la próxima semana conviene comprar: {lista}.")
    else:
        r.append("Según el modelo, su stock actual alcanza para cubrir la demanda estimada de la próxima semana.")
    sube = sorted(ctx["predicciones"], key=lambda p: -(p["cantidad"] - p["promedio"]))[:1]
    if sube and sube[0]["cantidad"] > sube[0]["promedio"] * 1.15:
        p = sube[0]
        r.append(f"Se espera que {p['nombre']} se venda más de lo habitual ({p['cantidad']:.0f} frente a un promedio de {p['promedio']:.0f}). Puede deberse a una fecha especial o a la temporada.")
    if ctx.get("modelo"):
        m = ctx["modelo"]
        nombre = {"RANDOM_FOREST": "Random Forest", "XGBOOST": "XGBoost", "PROMEDIO_MOVIL": "de promedio móvil"}.get(m["algoritmo"], m["algoritmo"])
        r.append(f"Las predicciones provienen del modelo {nombre} con un error medio de ±{m['mae']:.1f} unidades por producto y semana. Úselas como apoyo; la decisión final es suya.")
    return r


def recomendaciones(ctx):
    if not settings.GEMINI_API_KEY:
        return {"fuente": "local", "recomendaciones": _local(ctx)}
    prompt = ("Eres un asesor de pequeños negocios en El Alto, Bolivia. Con estos datos en JSON de un microemprendimiento, "
              "escribe entre 4 y 6 recomendaciones breves, concretas y en español sencillo, una por línea, sin viñetas ni markdown. "
              "Usa montos en Bs. No inventes datos que no estén en el JSON.\n" + json.dumps(ctx, ensure_ascii=False, default=str))
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent"
    req = urllib.request.Request(url, data=json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode(),
                                 headers={"Content-Type": "application/json", "x-goog-api-key": settings.GEMINI_API_KEY})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read())
        texto = data["candidates"][0]["content"]["parts"][0]["text"]
        lineas = [l.strip(" -•*") for l in texto.splitlines() if l.strip(" -•*")]
        return {"fuente": "gemini", "recomendaciones": lineas[:6]}
    except Exception:
        return {"fuente": "local", "recomendaciones": _local(ctx)}
