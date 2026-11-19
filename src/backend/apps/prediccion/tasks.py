from celery import shared_task

from . import ml


@shared_task(name="prediccion.entrenar_modelo")
def entrenar_modelo():
    mp = ml.entrenar()
    n = ml.generar_predicciones()
    return {"modelo": str(mp), "predicciones": n}


@shared_task(name="prediccion.generar_predicciones_semanales")
def generar_predicciones_semanales():
    return {"predicciones": ml.generar_predicciones()}
