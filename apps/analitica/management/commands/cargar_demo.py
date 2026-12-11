"""
Carga datos de demostración: seis emprendimientos de El Alto (peluches y regalos, ropa, accesorios de celulares,
laptops, repuestos de autos y artefactos del hogar) con fotos reales y precios referenciales en bolivianos,
un año de ventas simuladas, compradores, pedidos y reseñas. Al final entrena el modelo de Machine Learning y genera predicciones.

Uso:  python manage.py cargar_demo            (solo si la base está vacía)
      python manage.py cargar_demo --reiniciar (borra todo y vuelve a cargar)

Los datos de ventas son SIMULADOS con patrones realistas (días de la semana, temporadas y festividades).
"""
import math
import os
import random
from datetime import date, datetime, time, timedelta
from decimal import Decimal

import numpy as np
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.analitica.models import EventoCalendario
from apps.cuentas.models import Bitacora, Negocio, Prospecto, Resena, Usuario
from apps.inventario.models import Categoria, MovimientoInventario, Producto
from apps.prediccion import ml
from apps.prediccion.models import Alerta, ModeloPredictivo, Prediccion
from apps.ventas.models import DetallePedido, DetalleVenta, Pedido, Transaccion, Venta
from apps.ventas.services import ServicioPedidos

CLAVE_DEMO = "Demo2026!"

EVENTOS = [
    ("2025-11-02", "Todos Santos", "FERIADO"), ("2025-12-24", "Nochebuena", "FESTIVIDAD"), ("2025-12-25", "Navidad", "FERIADO"),
    ("2025-12-31", "Fin de año", "FESTIVIDAD"), ("2026-01-01", "Año Nuevo", "FERIADO"),
    ("2026-01-22", "Día del Estado Plurinacional", "FERIADO"), ("2026-01-24", "Feria de Alasita", "FERIA"),
    ("2026-02-02", "Inicio de clases", "FESTIVIDAD"), ("2026-02-14", "San Valentín", "FESTIVIDAD"),
    ("2026-02-16", "Carnaval", "FERIADO"), ("2026-02-17", "Carnaval", "FERIADO"),
    ("2026-03-06", "Aniversario de El Alto", "FESTIVIDAD"), ("2026-03-19", "Día del Padre", "FESTIVIDAD"),
    ("2026-04-03", "Viernes Santo", "FERIADO"), ("2026-04-12", "Día del Niño", "FESTIVIDAD"),
    ("2026-05-01", "Día del Trabajo", "FERIADO"), ("2026-05-27", "Día de la Madre", "FESTIVIDAD"),
    ("2026-05-30", "Gran Poder", "FESTIVIDAD"), ("2026-06-04", "Corpus Christi", "FERIADO"),
    ("2026-06-21", "Año Nuevo Andino Amazónico", "FERIADO"), ("2026-07-16", "Fiesta de La Paz", "FESTIVIDAD"),
    ("2026-07-23", "Día de la Amistad", "FESTIVIDAD"), ("2026-08-06", "Día de la Patria", "FERIADO"),
    ("2026-10-11", "Día de la Mujer Boliviana", "FESTIVIDAD"),
    ("2026-11-02", "Todos Santos", "FERIADO"), ("2026-12-24", "Nochebuena", "FESTIVIDAD"), ("2026-12-25", "Navidad", "FERIADO"),
    ("2026-12-31", "Fin de año", "FESTIVIDAD"), ("2027-01-01", "Año Nuevo", "FERIADO"),
    ("2027-01-22", "Día del Estado Plurinacional", "FERIADO"), ("2027-01-24", "Feria de Alasita", "FERIA"),
    ("2027-02-08", "Carnaval", "FERIADO"), ("2027-02-09", "Carnaval", "FERIADO"), ("2027-02-14", "San Valentín", "FESTIVIDAD"),
]

# Fotos reales de Pexels (licencia libre). Se descargan a la carpeta media/ la primera vez que se cargan los datos.
FOTO = "https://images.pexels.com/photos/{0}/pexels-photo-{0}.jpeg?auto=compress&cs=tinysrgb&w=640"

# Precios referenciales en bolivianos (Bs), mercado de El Alto y La Paz.
# (nombre, categoría, emoji de respaldo, unidad, precio Bs, unidades por semana, temporada, unidad de compra, id de foto)
NEGOCIOS = [
    {
        "dueno": ("Rosa", "Mamani Quispe", "rosa@emprend.bo", "71234567"),
        "nombre": "Osito Feliz · Peluches y Regalos", "rubro": "REGALOS", "zona": "La Ceja", "logo": 7842858,
        "direccion": "Av. 6 de Marzo esq. calle 2, galería Uyustus, local 14", "items_ticket": 1.5,
        "descripcion": "Peluches de todos los tamaños, rosas eternas y cajas de regalo armadas para San Valentín, cumpleaños y Día de la Madre.",
        "productos": [
            ("Oso de peluche gigante 1,5 m", "Peluches", "🧸", "unidad", 380.0, 2.2, "regalos", 1, 16496323),
            ("Oso de peluche grande 1 m", "Peluches", "🧸", "unidad", 220.0, 4, "regalos", 2, 5719233),
            ("Oso de peluche mediano 40 cm", "Peluches", "🧸", "unidad", 95.0, 9, "regalos", 6, 42230),
            ("Osito \"Te quiero\" con polera", "Peluches", "🧸", "unidad", 75.0, 11, "sanvalentin", 6, 7842858),
            ("Oso polar blanco 30 cm", "Peluches", "🐻‍❄️", "unidad", 65.0, 7, "regalos", 6, 754178),
            ("Conejito de peluche", "Peluches", "🐰", "unidad", 55.0, 6, "regalos", 6, 28908102),
            ("Osito clásico 25 cm", "Peluches", "🧸", "unidad", 45.0, 13, "regalos", 12, 37158),
            ("Ramo de rosas eternas", "Arreglos", "🌹", "unidad", 120.0, 5, "sanvalentin", 4, 11166470),
            ("Caja de regalo con moño", "Envolturas", "🎁", "unidad", 25.0, 16, "regalos", 20, 6102143),
            ("Caja negra de regalo premium", "Envolturas", "🎁", "unidad", 35.0, 9, "regalos", 12, 5872351),
        ],
    },
    {
        "dueno": ("Juan Carlos", "Quispe Limachi", "juan@emprend.bo", "72345678"),
        "nombre": "Moda Urbana JC", "rubro": "ROPA", "zona": "Feria 16 de Julio", "logo": 6764143,
        "direccion": "Feria 16 de Julio, calle Alfredo Sanjinés, puesto 412", "items_ticket": 1.4,
        "descripcion": "Jeans, chamarras, poleras y zapatillas para toda la familia. Tallas S a XXL.",
        "productos": [
            ("Chamarra de jean", "Chamarras", "🧥", "unidad", 260.0, 6, "invierno", 3, 16428589),
            ("Jean clásico hombre", "Pantalones", "👖", "unidad", 180.0, 10, "plana", 6, 6764143),
            ("Jean slim mujer", "Pantalones", "👖", "unidad", 170.0, 9, "plana", 6, 4109797),
            ("Jean recto azul oscuro", "Pantalones", "👖", "unidad", 160.0, 7, "plana", 6, 4210850),
            ("Polera de algodón blanca", "Poleras", "👕", "unidad", 45.0, 26, "verano", 12, 5746087),
            ("Pack 3 poleras de colores", "Poleras", "👕", "pack", 110.0, 7, "verano", 4, 4440567),
            ("Polera básica surtida", "Poleras", "👕", "unidad", 40.0, 18, "verano", 12, 581087),
            ("Zapatillas urbanas blancas", "Calzado", "👟", "par", 320.0, 4, "regalos", 2, 9660927),
            ("Zapatillas deportivas", "Calzado", "👟", "par", 280.0, 3.5, "escolar", 2, 10497369),
        ],
    },
    {
        "dueno": ("Juana", "Choque Apaza", "juana@emprend.bo", "73456789"),
        "nombre": "CeluMax Accesorios", "rubro": "CELULARES", "zona": "La Ceja", "logo": 7742552,
        "direccion": "Av. Juan Pablo II 2210, galería Alto Center, local 8", "items_ticket": 1.6,
        "descripcion": "Fundas, audífonos, cargadores rápidos, power banks y relojes inteligentes con garantía.",
        "productos": [
            ("Funda de silicona para celular", "Fundas", "📱", "unidad", 35.0, 42, "plana", 20, 7742552),
            ("Audífonos Bluetooth TWS", "Audio", "🎧", "unidad", 120.0, 12, "regalos", 6, 17810098),
            ("Audífonos inalámbricos negros", "Audio", "🎧", "unidad", 150.0, 8, "regalos", 6, 33298188),
            ("Audífonos inalámbricos rojos", "Audio", "🎧", "unidad", 135.0, 6, "regalos", 6, 32769441),
            ("Power bank 10 000 mAh", "Carga", "🔋", "unidad", 140.0, 9, "plana", 6, 14706040),
            ("Batería portátil 5 000 mAh", "Carga", "🔋", "unidad", 95.0, 10, "plana", 6, 5208777),
            ("Cargador rápido + cable USB-C", "Carga", "🔌", "unidad", 70.0, 24, "plana", 10, 37475677),
            ("Reloj inteligente deportivo", "Relojes", "⌚", "unidad", 250.0, 4, "regalos", 2, 267394),
            ("Smartwatch fitness", "Relojes", "⌚", "unidad", 190.0, 3.5, "regalos", 2, 4379289),
        ],
    },
    {
        "dueno": ("Marcelo", "Huanca Ticona", "marcelo@emprend.bo", "74567890"),
        "nombre": "TecnoPC Laptops", "rubro": "COMPUTACION", "zona": "Ciudad Satélite", "logo": 25636747,
        "direccion": "Plan 561, Av. Satélite 120, Ciudad Satélite", "items_ticket": 1.3,
        "descripcion": "Laptops nuevas para estudio, oficina y diseño, más mouse, teclados y accesorios.",
        "productos": [
            ("Laptop Core i5 · 8 GB · SSD 512 GB", "Laptops", "💻", "unidad", 4900.0, 1.6, "escolar", 1, 25636747),
            ("Laptop Core i7 · 16 GB · SSD 1 TB", "Laptops", "💻", "unidad", 7200.0, 0.8, "escolar", 1, 6355),
            ("Laptop estudiante Ryzen 3 · 8 GB", "Laptops", "💻", "unidad", 3300.0, 2.2, "escolar", 1, 8534385),
            ("Mouse inalámbrico", "Accesorios", "🖱️", "unidad", 65.0, 15, "escolar", 10, 15601241),
            ("Mouse óptico USB", "Accesorios", "🖱️", "unidad", 35.0, 16, "escolar", 10, 11571603),
            ("Combo teclado + mouse", "Accesorios", "⌨️", "unidad", 140.0, 7, "escolar", 5, 12786602),
            ("Kit gamer teclado + mouse RGB", "Accesorios", "🎮", "unidad", 320.0, 2.5, "regalos", 2, 30265373),
        ],
    },
    {
        "dueno": ("Carlos", "Alanoca Poma", "carlos@emprend.bo", "75678901"),
        "nombre": "AutoPartes El Alto", "rubro": "AUTOMOTRIZ", "zona": "Río Seco", "logo": 31574041,
        "direccion": "Av. Juan Pablo II, zona Río Seco, km 3", "items_ticket": 1.5,
        "descripcion": "Aceites, filtros, llantas, aros y accesorios para tu auto. Atendemos minibuses y particulares.",
        "productos": [
            ("Aceite de motor 10W-40 (4 L)", "Lubricantes", "🛢️", "galón", 210.0, 13, "plana", 6, 13065697),
            ("Aceite sintético 5W-30 (1 L)", "Lubricantes", "🛢️", "litro", 75.0, 16, "plana", 12, 13065696),
            ("Filtro de aceite", "Repuestos", "🔧", "unidad", 45.0, 15, "plana", 10, 13065700),
            ("Llanta 185/65 R15", "Llantas y aros", "🛞", "unidad", 520.0, 3.5, "invierno", 2, 244207),
            ("Aro de aleación 15\"", "Llantas y aros", "🛞", "unidad", 650.0, 1.6, "plana", 1, 31574041),
            ("Cubre volante de cuero", "Accesorios", "🚗", "unidad", 60.0, 8, "regalos", 6, 30782467),
            ("Volante deportivo", "Accesorios", "🚗", "unidad", 450.0, 1.2, "plana", 1, 13715053),
            ("Soporte de celular para auto", "Accesorios", "📱", "unidad", 45.0, 12, "plana", 10, 7738877),
        ],
    },
    {
        "dueno": ("Lucía", "Ticona Flores", "lucia@emprend.bo", "76789012"),
        "nombre": "Hogar Fácil Electrodomésticos", "rubro": "HOGAR", "zona": "Villa Adela", "logo": 3847432,
        "direccion": "Av. Bolivia esq. calle 6, Villa Adela", "items_ticket": 1.3,
        "descripcion": "Licuadoras, hervidores, planchas, cafeteras y más artefactos para tu casa, con garantía de un año.",
        "productos": [
            ("Hervidor eléctrico 1,7 L", "Cocina", "🫖", "unidad", 160.0, 8, "invierno", 4, 3847432),
            ("Licuadora 1,5 L · 600 W", "Cocina", "🥤", "unidad", 380.0, 4.5, "madre", 2, 7460165),
            ("Licuadora con vaso de vidrio", "Cocina", "🥤", "unidad", 450.0, 3, "madre", 2, 17890637),
            ("Cafetera eléctrica", "Cocina", "☕", "unidad", 290.0, 3, "madre", 2, 18071814),
            ("Tostadora 2 rebanadas", "Cocina", "🍞", "unidad", 170.0, 3.5, "madre", 2, 15206538),
            ("Plancha a vapor", "Cuidado de ropa", "👔", "unidad", 180.0, 5.5, "madre", 3, 28576632),
            ("Vaporizador de ropa vertical", "Cuidado de ropa", "👔", "unidad", 320.0, 2, "madre", 2, 10558201),
        ],
    },
]

COMPRADORES = [("María", "Flores Condori", "maria@correo.bo"), ("Luis", "Ticona Mamani", "luis@correo.bo"),
               ("Carla", "Apaza Choque", "carla@correo.bo"), ("Pedro", "Laura Quispe", "pedro@correo.bo"),
               ("Ana", "Gutiérrez Poma", "ana@correo.bo")]

DOW = {"REGALOS": [0.8, 0.8, 0.9, 1.05, 1.1, 1.35, 1.45], "ROPA": [0.6, 0.6, 0.7, 1.6, 0.8, 1.0, 1.7],
       "CELULARES": [0.9, 0.9, 1.0, 1.1, 1.0, 1.3, 1.4], "COMPUTACION": [1.1, 1.05, 1.0, 1.0, 1.1, 1.25, 0.5],
       "AUTOMOTRIZ": [1.15, 1.0, 1.0, 1.0, 1.05, 1.35, 0.6], "HOGAR": [0.8, 0.8, 0.9, 1.1, 1.0, 1.3, 1.5]}
ESCALA_GASTOS = {"REGALOS": 0.7, "ROPA": 0.8, "CELULARES": 0.7, "COMPUTACION": 1.6, "AUTOMOTRIZ": 1.2, "HOGAR": 1.1}


def _pico(doy, centro, ancho, alto):
    """Campana que sube antes de una fecha (centro, en día del año) y cae justo después."""
    dd = doy - centro
    return alto * math.exp(-(dd / ancho) ** 2) if dd <= 1 else alto * math.exp(-(dd / 1.5) ** 2)


def factor_temporada(tipo, d):
    m, doy = d.month, d.timetuple().tm_yday
    if tipo == "invierno":       # mayo a agosto en el Altiplano
        return 1 + 0.45 * math.exp(-((doy - 185) / 45) ** 2) - 0.1 * math.exp(-((doy - 15) / 40) ** 2)
    if tipo == "escolar":        # inicio de clases en febrero y retorno de invierno en julio
        return (0.6 + 1.4 * math.exp(-((doy - 34) / 14) ** 2) + 0.45 * math.exp(-((doy - 200) / 10) ** 2)
                + 0.3 * math.exp(-((doy - 355) / 9) ** 2) - 0.2 * (m == 1 and d.day < 15))
    if tipo == "verano":
        return 1 + 0.25 * math.cos(2 * math.pi * (doy - 15) / 365)
    if tipo == "sanvalentin":    # 14 de febrero, 23 de julio (amistad) y Navidad
        return 0.75 + _pico(doy, 45, 5, 3.2) + _pico(doy, 204, 4, 1.4) + _pico(doy, 147, 5, 0.8) + _pico(doy, 358, 8, 0.9)
    if tipo == "regalos":        # San Valentín, Día del Padre, del Niño, de la Madre, de la Amistad y Navidad
        return (0.8 + _pico(doy, 45, 5, 1.6) + _pico(doy, 78, 4, 0.4) + _pico(doy, 102, 4, 0.5) + _pico(doy, 147, 6, 0.9)
                + _pico(doy, 204, 4, 0.7) + _pico(doy, 284, 4, 0.4) + _pico(doy, 358, 10, 1.5))
    if tipo == "madre":          # artefactos: Día de la Madre (27 de mayo) y Navidad
        return 0.85 + _pico(doy, 147, 8, 1.6) + _pico(doy, 358, 10, 1.1) + 0.15 * math.exp(-((doy - 185) / 40) ** 2)
    if tipo == "fiestas":
        return 1 + 0.4 * math.exp(-((doy - 357) / 8) ** 2) + 0.35 * math.exp(-((doy - 2) / 5) ** 2)
    return 1.0


def descargar_fotos(ids, carpeta, log):
    """Descarga las fotos de Pexels a media/productos/demo. Devuelve {id: ruta relativa} de las que se bajaron."""
    import urllib.request
    from concurrent.futures import ThreadPoolExecutor

    carpeta.mkdir(parents=True, exist_ok=True)

    def bajar(pid):
        destino = carpeta / f"pexels-{pid}.jpg"
        if destino.exists() and destino.stat().st_size > 5000:
            return pid, True
        try:
            req = urllib.request.Request(FOTO.format(pid), headers={"User-Agent": "Mozilla/5.0 (EmprenD demo)"})
            with urllib.request.urlopen(req, timeout=12) as r:
                datos = r.read()
            if len(datos) < 5000:
                return pid, False
            destino.write_bytes(datos)
            return pid, True
        except Exception:
            return pid, False

    with ThreadPoolExecutor(max_workers=8) as ex:
        res = dict(ex.map(bajar, sorted(set(ids))))
    ok = sum(res.values())
    log(f"  Fotos reales: {ok} de {len(res)} guardadas en la carpeta media"
        + ("" if ok == len(res) else " (las demás se mostrarán desde internet)"))
    return {pid: f"productos/demo/pexels-{pid}.jpg" for pid, bien in res.items() if bien}


class Command(BaseCommand):
    help = "Carga datos de demostración y entrena el modelo predictivo."

    def add_arguments(self, parser):
        parser.add_argument("--reiniciar", action="store_true")
        parser.add_argument("--semanas", type=int, default=52)

    def handle(self, *args, **opt):
        if Usuario.objects.exists() and not opt["reiniciar"]:
            self.stdout.write(self.style.WARNING("La base ya tiene datos. Use --reiniciar para volver a cargarlos."))
            return
        semilla = int(os.environ.get("DEMO_SEMILLA", "2026"))
        rng = np.random.default_rng(semilla)
        random.seed(semilla)
        with transaction.atomic():
            if opt["reiniciar"]:
                from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
                from apps.inventario.models import Faltante
                from django.contrib.admin.models import LogEntry
                # borrado directo de hijos a padres: rápido y sin el límite de variables de SQLite
                for M in (BlacklistedToken, OutstandingToken, LogEntry, Alerta, Prediccion, ModeloPredictivo, DetallePedido,
                          Pedido, DetalleVenta, Venta, Transaccion, Faltante, MovimientoInventario, Producto, Categoria,
                          Resena, Negocio, Bitacora, Prospecto, EventoCalendario):
                    M.objects.all()._raw_delete(M.objects.db)
                Usuario.groups.through.objects.all()._raw_delete(Usuario.objects.db)
                Usuario.user_permissions.through.objects.all()._raw_delete(Usuario.objects.db)
                Usuario.objects.all()._raw_delete(Usuario.objects.db)
            self.stdout.write("Creando usuarios y negocios...")
            Usuario.objects.create_superuser(email="admin@emprend.bo", password="Admin2026!", nombre="Danner Fidel",
                                             apellido="Condori Candia", telefono="")
            for f, n, t in EVENTOS:
                EventoCalendario.objects.update_or_create(fecha=f, nombre=n, defaults={"tipo": t})
            from apps.analitica.calendario import cargar_calendario
            cargar_calendario(EventoCalendario)  # calendario alteño completo (2026-2028)
            fechas_evento = {date.fromisoformat(f) for f, _, _ in EVENTOS}

            self.stdout.write("Descargando fotos reales de los productos...")
            ids = [pr[-1] for sp in NEGOCIOS for pr in sp["productos"]] + [sp["logo"] for sp in NEGOCIOS]
            locales = descargar_fotos(ids, Path(settings.MEDIA_ROOT) / "productos" / "demo", self.stdout.write)

            hoy = timezone.localdate()
            inicio = hoy - timedelta(weeks=opt["semanas"])
            tz = timezone.get_current_timezone()
            productos_negocio = []
            for spec in NEGOCIOS:
                nom, ape, email, tel = spec["dueno"]
                u = Usuario.objects.create_user(email=email, password=CLAVE_DEMO, nombre=nom, apellido=ape, telefono=tel,
                                                rol=Usuario.Rol.EMPRENDEDOR)
                neg = Negocio.objects.create(propietario=u, nombre=spec["nombre"], rubro=spec["rubro"], descripcion=spec["descripcion"],
                                             direccion=spec["direccion"], zona=spec["zona"], telefono=tel,
                                             logo=locales.get(spec["logo"]) or None)
                cats = {}
                prods = []
                for i, (pn, cat, emo, uni, precio, base, temp, ucompra, foto) in enumerate(spec["productos"], 1):
                    base = base * (3.0 if precio < 200 else 1.6)   # volumen de un puesto con buena clientela
                    if cat not in cats:
                        cats[cat] = Categoria.objects.create(negocio=neg, nombre=cat)
                    p = Producto.objects.create(
                        negocio=neg, categoria=cats[cat], codigo=f"P-{i:04d}", nombre=pn, emoji=emo, unidad=uni,
                        precio_venta=Decimal(str(precio)), costo=(Decimal(str(precio)) * Decimal("0.72")).quantize(Decimal("0.01")),
                        stock_actual=100000, stock_minimo=max(2, int(base * 0.35)), unidad_compra=ucompra,
                        descripcion=f"{pn} disponible en {spec['nombre']}.",
                        foto=locales.get(foto) or None, foto_url="" if foto in locales else FOTO.format(foto))
                    p._base, p._temp = base, temp
                    prods.append(p)
                productos_negocio.append((u, neg, spec, prods))

            self.stdout.write("Simulando un año de ventas...")
            for u, neg, spec, prods in productos_negocio:
                ventas, detalles = [], []
                dow = DOW[spec["rubro"]]
                tendencia = rng.uniform(0.02, 0.12)
                d = inicio
                ahora = timezone.localtime()
                while d <= hoy:
                    evento = 1.0
                    for fe in fechas_evento:
                        dd = (fe - d).days
                        if 0 <= dd <= 3:
                            evento = max(evento, 1.3 if dd else 1.15)
                    t = (d - inicio).days / 365
                    # semana de pago de sueldos: los primeros días del mes se compra más
                    pago = 1.4 if d.day <= 5 else (1.1 if d.day >= 28 else 0.85)
                    if spec["rubro"] in ("COMPUTACION", "HOGAR"):
                        pago = 1 + (pago - 1) * 1.2
                    lineas = []
                    for p in prods:
                        lam = p._base / 7 * dow[d.weekday()] * factor_temporada(p._temp, d) * evento * pago * (1 + tendencia * t)
                        q = int(rng.poisson(max(lam, 0.01)))
                        if q:
                            lineas.append((p, q))
                    total_u = sum(q for _, q in lineas)
                    if total_u:
                        n_t = max(1, int(round(total_u / spec["items_ticket"])))
                        tickets = [dict() for _ in range(n_t)]
                        for p, q in lineas:
                            reparto = rng.multinomial(q, [1 / n_t] * n_t)
                            for k, c in enumerate(reparto):
                                if c:
                                    tickets[k][p] = c
                        for tk in tickets:
                            if not tk:
                                continue
                            minuto = int(rng.normal(13.5 * 60, 3.2 * 60))
                            minuto = min(max(minuto, 7 * 60 + 30), 20 * 60 + 45)
                            fh = timezone.make_aware(datetime.combine(d, time(minuto // 60, minuto % 60)), tz)
                            if fh > ahora:
                                continue
                            v = Venta(negocio=neg, usuario=u, fecha_hora=fh,
                                      metodo_pago="QR" if rng.random() < 0.28 else "EFECTIVO",
                                      total=sum(p.precio_venta * c for p, c in tk.items()))
                            v._items = tk
                            ventas.append(v)
                    d += timedelta(days=1)
                Venta.objects.bulk_create(ventas, batch_size=2000)
                for v in ventas:
                    for p, c in v._items.items():
                        detalles.append(DetalleVenta(venta=v, producto=p, cantidad=c, precio_unitario=p.precio_venta,
                                                     subtotal=p.precio_venta * c))
                DetalleVenta.objects.bulk_create(detalles, batch_size=5000)
                # algunas anulaciones de ejemplo
                for v in random.sample(ventas, 6):
                    Venta.objects.filter(pk=v.pk).update(anulada=True, motivo_anulacion="Error al registrar la cantidad")
                self.stdout.write(f"  {neg.nombre}: {len(ventas)} ventas, {len(detalles)} detalles")

                # stock actual: algunos productos quedan cortos para mostrar alertas y sugerencias
                for i, p in enumerate(prods):
                    nivel = p._base * rng.uniform(0.3, 0.8) if i % 3 == 0 else p._base * rng.uniform(2.2, 3.4)
                    p.stock_actual = max(0, int(round(nivel)))
                    p.save(update_fields=["stock_actual"])
                    MovimientoInventario.objects.create(producto=p, tipo="ENTRADA", cantidad=p.stock_actual + p._base,
                                                        motivo="Inventario inicial", usuario=u)
                # egresos mensuales
                mes = inicio.replace(day=5)
                while mes <= hoy:
                    escala = ESCALA_GASTOS[spec["rubro"]]
                    Transaccion.objects.create(negocio=neg, tipo="EGRESO", categoria="Alquiler", monto=Decimal(int(900 * escala)),
                                               descripcion="Alquiler del local", fecha=mes)
                    Transaccion.objects.create(negocio=neg, tipo="EGRESO", categoria="Servicios", monto=Decimal(int(rng.uniform(120, 260) * escala)),
                                               descripcion="Luz, agua e internet", fecha=mes + timedelta(days=3))
                    mes = (mes.replace(day=28) + timedelta(days=8)).replace(day=5)

            self.stdout.write("Creando compradores, pedidos y reseñas...")
            compradores = [Usuario.objects.create_user(email=e, password=CLAVE_DEMO, nombre=n, apellido=a,
                                                       telefono=f"76{random.randint(100000, 999999)}", rol=Usuario.Rol.COMPRADOR)
                           for n, a, e in COMPRADORES]
            comentarios = ["Muy buena atención y precios justos.", "Siempre encuentro lo que necesito.", "El pedido llegó rápido y completo.",
                           "Productos de buena calidad, recomendado.", "Buen trato, volveré a comprar."]
            for c in compradores:
                for _, neg, _, prods in random.sample(productos_negocio, 3):
                    Resena.objects.create(negocio=neg, comprador=c, calificacion=random.choice([4, 5, 5, 5, 4, 3]),
                                          comentario=random.choice(comentarios))
            estados = ["ENTREGADO", "ENTREGADO", "CONFIRMADO", "PENDIENTE", "PENDIENTE", "EN_CAMINO", "CANCELADO"]
            for k, c in enumerate(compradores * 2):
                u, neg, _, prods = productos_negocio[k % len(productos_negocio)]
                items = [{"producto_id": p.id, "cantidad": random.randint(1, 3)} for p in random.sample(prods, 2) if p.stock_actual >= 3]
                if not items:
                    continue
                ped = ServicioPedidos.crear_pedidos(c, items, random.choice(["RECOJO", "DELIVERY"]), random.choice(["EFECTIVO", "QR"]),
                                                    "Zona 16 de Julio, calle 5 #120", c.telefono, "")[0]
                destino = estados[k % len(estados)]
                camino = {"CONFIRMADO": ["CONFIRMADO"], "EN_CAMINO": ["CONFIRMADO", "EN_CAMINO"],
                          "ENTREGADO": ["CONFIRMADO", "ENTREGADO"], "CANCELADO": ["CANCELADO"]}.get(destino, [])
                for e in camino:
                    ServicioPedidos.cambiar_estado(ped, e, u)
            Alerta.objects.filter(tipo="PEDIDO").exclude(mensaje__contains="#").delete()

            for n, e, t, nn in [("Sofía Mendoza", "sofia@correo.bo", "75123456", "Cosméticos Sofía"),
                                ("Ramiro Alanoca", "ramiro@correo.bo", "79876543", "Ferretería Alanoca")]:
                Prospecto.objects.create(nombre=n, correo=e, telefono=t, nombre_negocio=nn,
                                         mensaje="Me interesa usar EmprenD en mi negocio.")

        self.stdout.write("Entrenando el modelo de Machine Learning...")
        mp = ml.entrenar()
        for r in mp.comparativa:
            self.stdout.write(f"  {r['nombre']:45s} MAE {r['mae']:7.2f}  RMSE {r['rmse']:7.2f}  WAPE {r['wape']:6.2f} %")
        self.stdout.write(self.style.SUCCESS(f"  Modelo publicado: {mp.algoritmo} (mejora {mp.mejora_pct} % sobre la referencia)"))
        n = ml.generar_predicciones()
        self.stdout.write(self.style.SUCCESS(f"Listo. {n} predicciones generadas."))
        self.stdout.write("Cuentas de prueba:  admin@emprend.bo / Admin2026!   rosa@emprend.bo / Demo2026!   maria@correo.bo / Demo2026!")
        self.stdout.write("Emprendedores: rosa, juan, juana, marcelo, carlos y lucia @emprend.bo (clave Demo2026!)")
