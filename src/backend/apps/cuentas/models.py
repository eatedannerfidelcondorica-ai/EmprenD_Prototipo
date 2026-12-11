from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class UsuarioManager(BaseUserManager):
    use_in_migrations = True

    def _crear(self, email, password, **extra):
        if not email:
            raise ValueError("El correo es obligatorio")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("is_staff", False)
        extra.setdefault("is_superuser", False)
        return self._crear(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        extra.update(is_staff=True, is_superuser=True, rol=Usuario.Rol.ADMINISTRADOR)
        return self._crear(email, password, **extra)


class Usuario(AbstractUser):
    class Rol(models.TextChoices):
        ADMINISTRADOR = "ADMINISTRADOR", "Administrador"
        EMPRENDEDOR = "EMPRENDEDOR", "Emprendedor"
        COMPRADOR = "COMPRADOR", "Comprador"
        EMPLEADO = "EMPLEADO", "Empleado"

    username = None
    first_name = None
    last_name = None
    email = models.EmailField("correo electrónico", unique=True)
    nombre = models.CharField(max_length=80)
    apellido = models.CharField(max_length=80, blank=True)
    telefono = models.CharField(max_length=20, blank=True)
    rol = models.CharField(max_length=15, choices=Rol.choices, default=Rol.COMPRADOR)
    foto = models.ImageField(upload_to="usuarios/", blank=True, null=True)
    # empleado: negocio donde trabaja (solo puede vender y atender pedidos)
    negocio_empleo = models.ForeignKey("Negocio", on_delete=models.CASCADE, null=True, blank=True, related_name="empleados")
    # verificación en dos pasos (TOTP)
    totp_secreto = models.CharField(max_length=64, blank=True)
    dos_pasos = models.BooleanField(default=False)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["nombre"]
    objects = UsuarioManager()

    class Meta:
        db_table = "usuario"
        verbose_name = "usuario"

    def __str__(self):
        return f"{self.nombre} {self.apellido} <{self.email}>"

    @property
    def nombre_completo(self):
        return f"{self.nombre} {self.apellido}".strip()

    @property
    def negocio_activo(self):
        """Negocio con el que trabaja el usuario: el propio (emprendedor) o el de su empleador (empleado)."""
        if self.rol == Usuario.Rol.EMPRENDEDOR:
            return getattr(self, "negocio", None)
        if self.rol == Usuario.Rol.EMPLEADO:
            return self.negocio_empleo
        return None


class Negocio(models.Model):
    class Estado(models.TextChoices):
        ACTIVO = "ACTIVO", "Activo"
        SUSPENDIDO = "SUSPENDIDO", "Suspendido"

    class Rubro(models.TextChoices):
        REGALOS = "REGALOS", "Peluches y regalos"
        ROPA = "ROPA", "Ropa y calzado"
        CELULARES = "CELULARES", "Accesorios de celulares"
        COMPUTACION = "COMPUTACION", "Laptops y computación"
        AUTOMOTRIZ = "AUTOMOTRIZ", "Accesorios y repuestos de autos"
        HOGAR = "HOGAR", "Artefactos del hogar"
        ABARROTES = "ABARROTES", "Abarrotes y despensa"
        PANADERIA = "PANADERIA", "Panadería y repostería"
        LIBRERIA = "LIBRERIA", "Librería y bazar"
        COMIDA = "COMIDA", "Comida y bebidas"
        TECNOLOGIA = "TECNOLOGIA", "Tecnología y accesorios"
        ARTESANIA = "ARTESANIA", "Artesanía"
        OTRO = "OTRO", "Otro"

    propietario = models.OneToOneField(Usuario, on_delete=models.CASCADE, related_name="negocio")
    nombre = models.CharField(max_length=120)
    rubro = models.CharField(max_length=15, choices=Rubro.choices, default=Rubro.OTRO)
    descripcion = models.TextField(blank=True)
    direccion = models.CharField(max_length=200, blank=True)
    zona = models.CharField(max_length=80, default="La Ceja")
    ciudad = models.CharField(max_length=60, default="El Alto")
    telefono = models.CharField(max_length=20, blank=True)
    horario = models.CharField(max_length=80, blank=True, default="Lunes a sábado, 8:00 a 20:00")
    logo = models.ImageField(upload_to="negocios/", blank=True, null=True)
    qr_pago = models.ImageField(upload_to="qr/", blank=True, null=True)
    acepta_delivery = models.BooleanField(default=True)
    estado = models.CharField(max_length=12, choices=Estado.choices, default=Estado.ACTIVO)
    creado = models.DateTimeField(auto_now_add=True)
    # programa de referidos
    codigo_referido = models.CharField(max_length=12, unique=True, null=True, blank=True)
    referido_por = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="referidos")
    meses_gratis = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "negocio"
        ordering = ["nombre"]

    def __str__(self):
        return self.nombre

    @staticmethod
    def generar_codigo():
        import secrets
        alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        while True:
            c = "EMP-" + "".join(secrets.choice(alfabeto) for _ in range(6))
            if not Negocio.objects.filter(codigo_referido=c).exists():
                return c

    def save(self, *args, **kwargs):
        if not self.codigo_referido:
            self.codigo_referido = self.generar_codigo()
        super().save(*args, **kwargs)


class Resena(models.Model):
    negocio = models.ForeignKey(Negocio, on_delete=models.CASCADE, related_name="resenas")
    comprador = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name="resenas")
    calificacion = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    comentario = models.TextField(blank=True)
    fecha = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "resena"
        ordering = ["-fecha"]
        constraints = [
            models.UniqueConstraint(fields=["negocio", "comprador"], name="resena_unica_por_comprador"),
            models.CheckConstraint(condition=models.Q(calificacion__gte=1, calificacion__lte=5), name="resena_calificacion_1_5"),
        ]


class Bitacora(models.Model):
    usuario = models.ForeignKey(Usuario, on_delete=models.SET_NULL, null=True, blank=True)
    accion = models.CharField(max_length=60)
    entidad = models.CharField(max_length=40, blank=True)
    entidad_id = models.CharField(max_length=40, blank=True)
    detalle = models.TextField(blank=True)
    ip = models.GenericIPAddressField(null=True, blank=True)
    fecha = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "bitacora"
        ordering = ["-fecha"]


class Prospecto(models.Model):
    """Contactos recibidos desde la página principal."""
    nombre = models.CharField(max_length=120)
    correo = models.EmailField()
    telefono = models.CharField(max_length=20, blank=True)
    nombre_negocio = models.CharField(max_length=120, blank=True)
    mensaje = models.TextField(blank=True)
    atendido = models.BooleanField(default=False)
    fecha = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "prospecto"
        ordering = ["-fecha"]
