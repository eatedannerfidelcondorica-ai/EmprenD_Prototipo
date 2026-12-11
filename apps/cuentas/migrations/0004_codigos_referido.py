import secrets

from django.db import migrations


def generar(apps, schema_editor):
    Negocio = apps.get_model("cuentas", "Negocio")
    alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    usados = set(Negocio.objects.exclude(codigo_referido=None).values_list("codigo_referido", flat=True))
    for n in Negocio.objects.filter(codigo_referido=None):
        c = None
        while c is None or c in usados:
            c = "EMP-" + "".join(secrets.choice(alfabeto) for _ in range(6))
        usados.add(c)
        n.codigo_referido = c
        n.save(update_fields=["codigo_referido"])


class Migration(migrations.Migration):
    dependencies = [("cuentas", "0003_negocio_codigo_referido_negocio_meses_gratis_and_more")]
    operations = [migrations.RunPython(generar, migrations.RunPython.noop)]
