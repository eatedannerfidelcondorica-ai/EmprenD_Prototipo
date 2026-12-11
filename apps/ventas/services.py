from collections import defaultdict
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.inventario.models import MovimientoInventario, Producto, StockInsuficiente
from apps.prediccion.models import Alerta

from .models import DetallePedido, DetalleVenta, Pedido, Venta


class ServicioVentas:
    """Modelo: reglas del negocio para registrar y anular ventas."""

    @staticmethod
    @transaction.atomic
    def registrar_venta(negocio, usuario, items, metodo_pago=Venta.Metodo.EFECTIVO, canal=Venta.Canal.TIENDA, fecha_hora=None,
                        id_cliente=None, sin_conexion=False):
        if not items:
            raise ValueError("La venta no tiene productos.")
        venta = Venta.objects.create(negocio=negocio, usuario=usuario, metodo_pago=metodo_pago, canal=canal,
                                     fecha_hora=fecha_hora or timezone.now(), id_cliente=id_cliente,
                                     registrada_sin_conexion=sin_conexion)
        for item in items:
            producto = Producto.objects.select_for_update().get(pk=item["producto_id"], negocio=negocio, activo=True)
            cantidad = int(item["cantidad"])
            if cantidad <= 0:
                raise ValueError("La cantidad debe ser mayor a cero.")
            if cantidad > producto.stock_actual:
                raise StockInsuficiente(producto)
            precio = producto.precio_venta
            DetalleVenta.objects.create(venta=venta, producto=producto, cantidad=cantidad,
                                        precio_unitario=precio, subtotal=precio * cantidad)
            producto.actualizar_stock(-cantidad)
            MovimientoInventario.objects.create(producto=producto, tipo=MovimientoInventario.Tipo.SALIDA,
                                                cantidad=-cantidad, motivo=f"Venta #{venta.pk}", usuario=usuario)
            if producto.necesita_reposicion():
                Alerta.crear_por_stock_minimo(producto)
        venta.calcular_total()
        return venta

    @staticmethod
    @transaction.atomic
    def anular_venta(venta, usuario, motivo):
        if venta.anulada:
            raise ValueError("La venta ya estaba anulada.")
        for d in venta.detalles.select_related("producto"):
            prod = Producto.objects.select_for_update().get(pk=d.producto_id)
            prod.actualizar_stock(d.cantidad)
            MovimientoInventario.objects.create(producto=prod, tipo=MovimientoInventario.Tipo.DEVOLUCION,
                                                cantidad=d.cantidad, motivo=f"Anulación venta #{venta.pk}", usuario=usuario)
        venta.anulada = True
        venta.motivo_anulacion = motivo[:200]
        venta.save(update_fields=["anulada", "motivo_anulacion"])
        return venta


class ServicioPedidos:
    TRANSICIONES = {
        Pedido.Estado.PENDIENTE: {Pedido.Estado.CONFIRMADO, Pedido.Estado.CANCELADO},
        Pedido.Estado.CONFIRMADO: {Pedido.Estado.EN_CAMINO, Pedido.Estado.ENTREGADO, Pedido.Estado.CANCELADO},
        Pedido.Estado.EN_CAMINO: {Pedido.Estado.ENTREGADO, Pedido.Estado.CANCELADO},
    }

    @staticmethod
    @transaction.atomic
    def crear_pedidos(comprador, items, tipo_entrega, metodo_pago, direccion="", telefono="", nota=""):
        """Un carrito puede tener productos de varios negocios: se crea un pedido por negocio."""
        por_negocio = defaultdict(list)
        for it in items:
            prod = Producto.objects.select_related("negocio").get(pk=it["producto_id"], activo=True, publicado=True)
            cant = int(it["cantidad"])
            if cant <= 0:
                raise ValueError("Cantidad no válida.")
            if cant > prod.stock_actual:
                raise StockInsuficiente(prod)
            por_negocio[prod.negocio].append((prod, cant))
        pedidos = []
        for negocio, lineas in por_negocio.items():
            entrega = tipo_entrega if negocio.acepta_delivery else Pedido.Entrega.RECOJO
            ped = Pedido.objects.create(comprador=comprador, negocio=negocio, tipo_entrega=entrega,
                                        metodo_pago=metodo_pago, direccion_entrega=direccion,
                                        telefono_contacto=telefono or comprador.telefono, nota=nota)
            total = Decimal("0")
            for prod, cant in lineas:
                sub = prod.precio_venta * cant
                DetallePedido.objects.create(pedido=ped, producto=prod, cantidad=cant,
                                             precio_unitario=prod.precio_venta, subtotal=sub)
                total += sub
            ped.total = total
            ped.save(update_fields=["total"])
            Alerta.objects.create(negocio=negocio, tipo=Alerta.Tipo.PEDIDO,
                                  mensaje=f"Nuevo pedido #{ped.pk} de {comprador.nombre} por Bs {total:.2f}.")
            pedidos.append(ped)
        return pedidos

    @classmethod
    @transaction.atomic
    def cambiar_estado(cls, pedido, nuevo, usuario):
        if nuevo not in cls.TRANSICIONES.get(pedido.estado, set()):
            raise ValueError(f"No se puede pasar de {pedido.get_estado_display()} a {Pedido.Estado(nuevo).label}.")
        if nuevo == Pedido.Estado.ENTREGADO:
            items = [{"producto_id": d.producto_id, "cantidad": d.cantidad} for d in pedido.detalles.all()]
            venta = ServicioVentas.registrar_venta(pedido.negocio, usuario, items, metodo_pago=pedido.metodo_pago,
                                                   canal=Venta.Canal.EN_LINEA)
            pedido.venta = venta
        pedido.estado = nuevo
        pedido.save(update_fields=["estado", "venta"])
        return pedido
