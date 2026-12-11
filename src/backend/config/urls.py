from django.conf import settings
from django.contrib import admin
from django.http import FileResponse, Http404, HttpResponse
from django.urls import include, path, re_path
from django.views.static import serve
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from apps.analitica import views as an
from apps.analitica import mercado
from apps.cuentas import extra
from apps.cuentas import views as cu
from apps.inventario import views as inv
from apps.prediccion import views as pr
from apps.ventas import views as ve

r = DefaultRouter()
r.register("categorias", inv.CategoriaViewSet, basename="categoria")
r.register("productos", inv.ProductoViewSet, basename="producto")
r.register("movimientos", inv.MovimientoViewSet, basename="movimiento")
r.register("tienda/productos", inv.ProductoTiendaViewSet, basename="tienda-producto")
r.register("tienda/negocios", cu.NegocioPublicoViewSet, basename="tienda-negocio")
r.register("ventas", ve.VentaViewSet, basename="venta")
r.register("pedidos", ve.PedidoNegocioViewSet, basename="pedido")
r.register("mis-pedidos", ve.MisPedidosViewSet, basename="mis-pedido")
r.register("transacciones", ve.TransaccionViewSet, basename="transaccion")
r.register("alertas", pr.AlertaViewSet, basename="alerta")
r.register("admin/usuarios", cu.AdminUsuarioViewSet, basename="admin-usuario")
r.register("admin/negocios", cu.AdminNegocioViewSet, basename="admin-negocio")
r.register("admin/prospectos", cu.AdminProspectoViewSet, basename="admin-prospecto")
r.register("admin/bitacora", cu.AdminBitacoraViewSet, basename="admin-bitacora")
r.register("admin/modelos", pr.ModeloAdminViewSet, basename="admin-modelo")

api = [
    path("auth/token/", cu.LoginView.as_view()),
    path("auth/token/refresh/", TokenRefreshView.as_view()),
    path("auth/registro/", cu.RegistroView.as_view()),
    path("auth/logout/", cu.logout),
    path("auth/me/", cu.MeView.as_view()),
    path("auth/cambiar-password/", cu.cambiar_password),
    path("mi-negocio/", cu.MiNegocioView.as_view()),
    path("mi-negocio/empleados/", extra.EmpleadosView.as_view()),
    path("mi-negocio/empleados/<int:pk>/", extra.EmpleadoDetalleView.as_view()),
    path("mi-negocio/exportar/", extra.exportar_mis_datos),
    path("auth/2fa/configurar/", extra.dos_pasos_configurar),
    path("auth/2fa/activar/", extra.dos_pasos_activar),
    path("auth/2fa/desactivar/", extra.dos_pasos_desactivar),
    path("analitica/comparacion/", mercado.comparacion),
    path("precios-sugeridos/", mercado.precios_sugeridos),
    path("precios-sugeridos/aplicar/", mercado.aplicar_precio),
    path("resenas/", cu.ResenaView.as_view()),
    path("prospectos/", cu.crear_prospecto),
    path("analitica/panel/", an.panel_negocio),
    path("analitica/admin/", an.panel_admin),
    path("analitica/publico/", an.estadisticas_publicas),
    path("analitica/eventos/", an.eventos),
    path("reportes/ventas.xlsx", an.reporte_ventas_excel),
    path("reportes/inventario.xlsx", an.reporte_inventario_excel),
    path("predicciones/", pr.predicciones_negocio),
    path("predicciones/actualizar/", pr.actualizar_predicciones),
    path("predicciones/asistente/", pr.asistente),
    path("predicciones/producto/<int:pk>/", pr.prediccion_producto),
    path("", include(r.urls)),
]


def spa(request, *args, **kwargs):
    """Entrega la aplicación React para cualquier ruta que no sea de la API."""
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        return HttpResponse("<h2>EmprenD</h2><p>Falta compilar la interfaz: ejecute <code>npm run build</code> en la carpeta frontend.</p>")
    return FileResponse(open(index, "rb"), content_type="text/html")


urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/v1/", include(api)),
]
if settings.SERVE_MEDIA:
    urlpatterns += [re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT})]
urlpatterns += [re_path(r"^(?!api/|media/|static/|django-admin/).*$", spa)]
