from django.contrib import admin

from .models import Alerta, ModeloPredictivo, Prediccion

admin.site.register([ModeloPredictivo, Prediccion, Alerta])
