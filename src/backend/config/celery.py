import os

from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
app = Celery("emprend")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
app.conf.beat_schedule = {
    # cada domingo a las 23:00 se generan las predicciones de la semana siguiente
    "predicciones-semanales": {"task": "prediccion.generar_predicciones_semanales", "schedule": crontab(hour=23, minute=0, day_of_week=0)},
    # el primer domingo de cada mes se reentrena el modelo con los datos nuevos
    "reentrenamiento-mensual": {"task": "prediccion.entrenar_modelo", "schedule": crontab(hour=22, minute=0, day_of_week=0, day_of_month="1-7")},
}
