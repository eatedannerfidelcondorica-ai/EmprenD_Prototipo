from celery import shared_task


@shared_task(name="analitica.respaldo_diario")
def respaldo_diario():
    from .management.commands.respaldar import hacer_respaldo
    archivo, _ = hacer_respaldo(30)
    return archivo.name
