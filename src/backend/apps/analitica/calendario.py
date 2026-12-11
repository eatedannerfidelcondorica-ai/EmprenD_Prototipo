"""Calendario comercial alteño: feriados, ferias y festividades que mueven las ventas en El Alto.

El modelo de predicción usa estas fechas como variable de calendario y las nombra al explicar
por qué espera más o menos ventas en una semana."""

EVENTOS_ALTENOS = [
    # 2026
    ("2026-01-01", "Año Nuevo", "FERIADO"), ("2026-01-22", "Día del Estado Plurinacional", "FERIADO"),
    ("2026-01-24", "Feria de Alasita", "FERIA"), ("2026-02-02", "Inicio de clases", "FESTIVIDAD"),
    ("2026-02-14", "San Valentín", "FESTIVIDAD"), ("2026-02-16", "Carnaval", "FERIADO"), ("2026-02-17", "Carnaval", "FERIADO"),
    ("2026-03-06", "Aniversario de El Alto", "FESTIVIDAD"), ("2026-03-19", "Día del Padre", "FESTIVIDAD"),
    ("2026-04-03", "Viernes Santo", "FERIADO"), ("2026-04-12", "Día del Niño", "FESTIVIDAD"),
    ("2026-05-01", "Día del Trabajo", "FERIADO"), ("2026-05-27", "Día de la Madre", "FESTIVIDAD"),
    ("2026-05-30", "Gran Poder", "FESTIVIDAD"), ("2026-06-04", "Corpus Christi", "FERIADO"),
    ("2026-06-06", "Día del Maestro", "FESTIVIDAD"), ("2026-06-21", "Año Nuevo Andino Amazónico", "FERIADO"),
    ("2026-07-16", "Fiesta de La Paz", "FESTIVIDAD"), ("2026-07-23", "Día de la Amistad", "FESTIVIDAD"),
    ("2026-08-06", "Día de la Patria", "FERIADO"), ("2026-09-21", "Día del Estudiante", "FESTIVIDAD"),
    ("2026-10-11", "Día de la Mujer Boliviana", "FESTIVIDAD"), ("2026-11-01", "Todos Santos", "FESTIVIDAD"),
    ("2026-11-02", "Todos Santos", "FERIADO"), ("2026-12-18", "Pago de aguinaldo", "FESTIVIDAD"),
    ("2026-12-24", "Nochebuena", "FESTIVIDAD"), ("2026-12-25", "Navidad", "FERIADO"), ("2026-12-31", "Fin de año", "FESTIVIDAD"),
    # 2027
    ("2027-01-01", "Año Nuevo", "FERIADO"), ("2027-01-22", "Día del Estado Plurinacional", "FERIADO"),
    ("2027-01-24", "Feria de Alasita", "FERIA"), ("2027-02-01", "Inicio de clases", "FESTIVIDAD"),
    ("2027-02-08", "Carnaval", "FERIADO"), ("2027-02-09", "Carnaval", "FERIADO"), ("2027-02-14", "San Valentín", "FESTIVIDAD"),
    ("2027-03-06", "Aniversario de El Alto", "FESTIVIDAD"), ("2027-03-19", "Día del Padre", "FESTIVIDAD"),
    ("2027-03-26", "Viernes Santo", "FERIADO"), ("2027-04-12", "Día del Niño", "FESTIVIDAD"),
    ("2027-05-01", "Día del Trabajo", "FERIADO"), ("2027-05-22", "Gran Poder", "FESTIVIDAD"),
    ("2027-05-27", "Día de la Madre", "FESTIVIDAD"), ("2027-05-27", "Corpus Christi", "FERIADO"),
    ("2027-06-06", "Día del Maestro", "FESTIVIDAD"), ("2027-06-21", "Año Nuevo Andino Amazónico", "FERIADO"),
    ("2027-07-16", "Fiesta de La Paz", "FESTIVIDAD"), ("2027-07-23", "Día de la Amistad", "FESTIVIDAD"),
    ("2027-08-06", "Día de la Patria", "FERIADO"), ("2027-09-21", "Día del Estudiante", "FESTIVIDAD"),
    ("2027-10-11", "Día de la Mujer Boliviana", "FESTIVIDAD"), ("2027-11-01", "Todos Santos", "FESTIVIDAD"),
    ("2027-11-02", "Todos Santos", "FERIADO"), ("2027-12-18", "Pago de aguinaldo", "FESTIVIDAD"),
    ("2027-12-24", "Nochebuena", "FESTIVIDAD"), ("2027-12-25", "Navidad", "FERIADO"), ("2027-12-31", "Fin de año", "FESTIVIDAD"),
    # 2028
    ("2028-01-01", "Año Nuevo", "FERIADO"), ("2028-01-22", "Día del Estado Plurinacional", "FERIADO"),
    ("2028-01-24", "Feria de Alasita", "FERIA"), ("2028-02-07", "Inicio de clases", "FESTIVIDAD"),
    ("2028-02-14", "San Valentín", "FESTIVIDAD"), ("2028-02-28", "Carnaval", "FERIADO"), ("2028-02-29", "Carnaval", "FERIADO"),
    ("2028-03-06", "Aniversario de El Alto", "FESTIVIDAD"), ("2028-03-19", "Día del Padre", "FESTIVIDAD"),
    ("2028-04-12", "Día del Niño", "FESTIVIDAD"), ("2028-04-14", "Viernes Santo", "FERIADO"),
    ("2028-05-01", "Día del Trabajo", "FERIADO"), ("2028-05-27", "Día de la Madre", "FESTIVIDAD"),
    ("2028-06-06", "Día del Maestro", "FESTIVIDAD"), ("2028-06-10", "Gran Poder", "FESTIVIDAD"),
    ("2028-06-15", "Corpus Christi", "FERIADO"), ("2028-06-21", "Año Nuevo Andino Amazónico", "FERIADO"),
    ("2028-07-16", "Fiesta de La Paz", "FESTIVIDAD"), ("2028-07-23", "Día de la Amistad", "FESTIVIDAD"),
    ("2028-08-06", "Día de la Patria", "FERIADO"), ("2028-09-21", "Día del Estudiante", "FESTIVIDAD"),
    ("2028-10-11", "Día de la Mujer Boliviana", "FESTIVIDAD"), ("2028-11-01", "Todos Santos", "FESTIVIDAD"),
    ("2028-11-02", "Todos Santos", "FERIADO"), ("2028-12-18", "Pago de aguinaldo", "FESTIVIDAD"),
    ("2028-12-24", "Nochebuena", "FESTIVIDAD"), ("2028-12-25", "Navidad", "FERIADO"), ("2028-12-31", "Fin de año", "FESTIVIDAD"),
]


def cargar_calendario(EventoCalendario):
    n = 0
    for f, nombre, tipo in EVENTOS_ALTENOS:
        _, creado = EventoCalendario.objects.update_or_create(fecha=f, nombre=nombre, defaults={"tipo": tipo})
        n += int(creado)
    return n
