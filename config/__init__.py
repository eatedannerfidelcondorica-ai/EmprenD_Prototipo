# Celery es opcional: en el servidor de demostración en la nube no se instala.
try:
    from .celery import app as celery_app
    __all__ = ("celery_app",)
except ImportError:  # pragma: no cover
    celery_app = None
