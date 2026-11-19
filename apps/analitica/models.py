from django.db import models


class EventoCalendario(models.Model):
    """Feriados, ferias y festividades que el modelo usa como variables de calendario."""

    class Tipo(models.TextChoices):
        FERIADO = "FERIADO", "Feriado"
        FERIA = "FERIA", "Feria"
        FESTIVIDAD = "FESTIVIDAD", "Festividad"

    fecha = models.DateField(db_index=True)
    nombre = models.CharField(max_length=100)
    tipo = models.CharField(max_length=12, choices=Tipo.choices, default=Tipo.FERIADO)

    class Meta:
        db_table = "evento_calendario"
        ordering = ["fecha"]
        constraints = [models.UniqueConstraint(fields=["fecha", "nombre"], name="evento_unico")]

    def __str__(self):
        return f"{self.fecha} {self.nombre}"
