from django.contrib import admin

from .models import Categoria, MovimientoInventario, Producto


@admin.register(Producto)
class ProductoAdmin(admin.ModelAdmin):
    list_display = ("nombre", "negocio", "categoria", "precio_venta", "stock_actual", "stock_minimo", "publicado", "activo")
    list_filter = ("negocio", "publicado", "activo")
    search_fields = ("nombre", "codigo", "negocio__nombre")
    list_editable = ("precio_venta", "stock_minimo", "publicado")


@admin.register(Categoria)
class CategoriaAdmin(admin.ModelAdmin):
    list_display = ("nombre", "negocio")
    list_filter = ("negocio",)


@admin.register(MovimientoInventario)
class MovimientoAdmin(admin.ModelAdmin):
    list_display = ("fecha", "producto", "tipo", "cantidad", "motivo", "usuario")
    list_filter = ("tipo",)
