from django.db import migrations


def cargar(apps, schema_editor):
    from apps.analitica.calendario import cargar_calendario
    cargar_calendario(apps.get_model("analitica", "EventoCalendario"))


class Migration(migrations.Migration):
    dependencies = [("analitica", "0001_initial")]
    operations = [migrations.RunPython(cargar, migrations.RunPython.noop)]
