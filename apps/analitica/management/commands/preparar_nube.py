"""Prepara la base de datos de la nube: si está vacía, carga los datos de demostración.

Uso: python manage.py preparar_nube   (se ejecuta después de migrate en cada despliegue)
"""
from pathlib import Path

from io import StringIO

from django.apps import apps
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import connection

from apps.cuentas.models import Usuario


class Command(BaseCommand):
    help = "Carga los datos de demostración si la base de datos está vacía."

    def handle(self, *args, **opciones):
        if Usuario.objects.exists():
            self.stdout.write("La base de datos ya tiene datos; no se carga nada.")
            return
        archivo = Path(__file__).resolve().parents[2] / "fixtures" / "demo.json.gz"
        self.stdout.write(f"Cargando datos de demostración desde {archivo.name}...")
        call_command("loaddata", str(archivo), verbosity=1)
        # en PostgreSQL los contadores de id quedan atrás tras cargar ids fijos: se ajustan
        if connection.vendor == "postgresql":
            sql = StringIO()
            etiquetas = sorted({m._meta.app_label for m in apps.get_models()})
            call_command("sqlsequencereset", *etiquetas, stdout=sql, no_color=True)
            with connection.cursor() as c:
                c.execute(sql.getvalue())
        self.stdout.write(self.style.SUCCESS("Datos de demostración cargados."))
