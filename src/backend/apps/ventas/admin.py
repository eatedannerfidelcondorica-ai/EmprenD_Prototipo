from django.contrib import admin

from .models import DetallePedido, DetalleVenta, Pedido, Transaccion, Venta


class DetalleVentaInline(admin.TabularInline):
    model = DetalleVenta
    extra = 0


class DetallePedidoInline(admin.TabularInline):
    model = DetallePedido
    extra = 0


@admin.register(Venta)
class VentaAdmin(admin.ModelAdmin):
    list_display = ("id", "negocio", "fecha_hora", "total", "metodo_pago", "anulada")
    list_filter = ("negocio", "metodo_pago", "anulada")
    date_hierarchy = "fecha_hora"
    inlines = [DetalleVentaInline]


@admin.register(Pedido)
class PedidoAdmin(admin.ModelAdmin):
    list_display = ("id", "negocio", "comprador", "estado", "total", "fecha")
    list_filter = ("estado", "negocio")
    inlines = [DetallePedidoInline]


@admin.register(Transaccion)
class TransaccionAdmin(admin.ModelAdmin):
    list_display = ("fecha", "negocio", "tipo", "categoria", "monto")
    list_filter = ("tipo", "negocio")
