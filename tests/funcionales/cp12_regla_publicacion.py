"""CP12: el sistema no publica un modelo que no supera al de referencia.
Ejecutar desde src/backend:  python manage.py shell < ../../tests/funcionales/cp12_regla_publicacion.py
"""
from apps.prediccion import ml

ml.UMBRAL_MEJORA = 0.99   # se exige una mejora imposible para forzar el caso
r = ml.entrenar(guardar=False)
assert r["publicado"]["algoritmo"] == "PROMEDIO_MOVIL", r["publicado"]
print("CP12 APROBADO: con mejora de", round(r["mejora"] * 100, 1), "% (< 99 %) se mantiene el modelo de referencia")
