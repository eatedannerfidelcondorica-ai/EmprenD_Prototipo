"""Respaldo automático de la base de datos en un archivo JSON comprimido.

Uso: python manage.py respaldar [--conservar 30]
Celery lo ejecuta todos los días a las 02:30 (ver config/celery.py)."""
import gzip
import io
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand

APPS = ["cuentas", "inventario", "ventas", "prediccion", "analitica"]


def hacer_respaldo(conservar=30):
    carpeta = Path(settings.MEDIA_ROOT) / "respaldos"
    carpeta.mkdir(parents=True, exist_ok=True)
    buf = io.StringIO()
    call_command("dumpdata", *APPS, "--natural-foreign", "--indent", "0", stdout=buf)
    archivo = carpeta / f"respaldo_{datetime.now():%Y%m%d_%H%M%S}.json.gz"
    with gzip.open(archivo, "wt", encoding="utf-8") as f:
        f.write(buf.getvalue())
    viejos = sorted(carpeta.glob("respaldo_*.json.gz"))[:-conservar] if conservar > 0 else []
    for v in viejos:
        v.unlink(missing_ok=True)
    return archivo, len(viejos)


class Command(BaseCommand):
    help = "Crea un respaldo comprimido de los datos y conserva solo los más recientes."

    def add_arguments(self, parser):
        parser.add_argument("--conservar", type=int, default=30, help="Cantidad de respaldos que se guardan (por defecto 30).")

    def handle(self, *args, **opt):
        archivo, borrados = hacer_respaldo(opt["conservar"])
        self.stdout.write(self.style.SUCCESS(f"Respaldo creado: {archivo.name} ({archivo.stat().st_size / 1024:.0f} KB). "
                                             f"Respaldos antiguos eliminados: {borrados}."))
