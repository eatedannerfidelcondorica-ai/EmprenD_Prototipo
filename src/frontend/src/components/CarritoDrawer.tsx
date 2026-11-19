import { useMutation, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { Bike, Minus, Plus, QrCode, ShoppingBag, Store, Trash2, Wallet, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ImagenProducto, Modal, Spinner } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useCarrito } from '@/lib/carrito'
import { Bs } from '@/lib/formato'

export function CarritoDrawer() {
  const { items, abierto, setAbierto, cambiar, quitar, total, vaciar } = useCarrito()
  const { usuario } = useAuth()
  const nav = useNavigate()
  const qc = useQueryClient()
  const [checkout, setCheckout] = useState(false)
  const [entrega, setEntrega] = useState<'RECOJO' | 'DELIVERY'>('RECOJO')
  const [pago, setPago] = useState<'EFECTIVO' | 'QR'>('EFECTIVO')
  const [direccion, setDireccion] = useState('')
  const [telefono, setTelefono] = useState(usuario?.telefono ?? '')
  const [nota, setNota] = useState('')
  const negocios = [...new Set(items.map((i) => i.negocio_nombre))]

  const enviar = useMutation({
    mutationFn: async () => (await api.post('/mis-pedidos/', {
      items: items.map((i) => ({ producto_id: i.id, cantidad: i.cantidad })),
      tipo_entrega: entrega, metodo_pago: pago, direccion_entrega: direccion, telefono_contacto: telefono, nota,
    })).data,
    onSuccess: (pedidos) => {
      vaciar(); setCheckout(false); setAbierto(false)
      qc.invalidateQueries({ queryKey: ['mis-pedidos'] })
      toast.success(pedidos.length > 1 ? `¡Listo! Se crearon ${pedidos.length} pedidos, uno por cada negocio.` : '¡Pedido enviado! El negocio lo confirmará pronto.')
      nav('/mis-pedidos')
    },
    onError: (e) => toast.error(mensajeError(e)),
  })

  const irCheckout = () => {
    if (!usuario) { setAbierto(false); toast.info('Inicia sesión o crea tu cuenta de comprador para hacer tu pedido.'); nav('/ingresar?siguiente=/tienda'); return }
    if (usuario.rol !== 'COMPRADOR') { toast.error('Los pedidos se realizan con una cuenta de comprador.'); return }
    setCheckout(true)
  }

  return (
    <>
      <div className={clsx('fixed inset-0 z-50 transition', abierto ? 'pointer-events-auto' : 'pointer-events-none')}>
        <div className={clsx('absolute inset-0 bg-ink-950/50 transition-opacity', abierto ? 'opacity-100' : 'opacity-0')} onClick={() => setAbierto(false)} />
        <aside className={clsx('absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-300', abierto ? 'translate-x-0' : 'translate-x-full')}>
          <div className="flex items-center justify-between border-b px-6 py-5">
            <h3 className="flex items-center gap-2 text-lg font-bold text-ink-900"><ShoppingBag className="h-5 w-5 text-brand-500" /> Tu carrito</h3>
            <button onClick={() => setAbierto(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
          </div>
          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="grid h-20 w-20 place-items-center rounded-3xl bg-brand-50 text-4xl">🛒</div>
              <p className="font-bold text-ink-900">Tu carrito está vacío</p>
              <p className="text-sm text-slate-500">Explora los productos de los emprendimientos de El Alto.</p>
              <button className="btn-primary mt-2" onClick={() => { setAbierto(false); nav('/tienda') }}>Ir a la tienda</button>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {items.map((i) => (
                  <div key={i.id} className="flex gap-3 rounded-2xl p-2 ring-1 ring-slate-100">
                    <ImagenProducto foto={i.foto} emoji={i.emoji} id={i.id} className="h-16 w-16 text-3xl" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink-900">{i.nombre}</p>
                      <p className="text-xs text-slate-500">{i.negocio_nombre}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex items-center rounded-lg ring-1 ring-slate-200">
                          <button className="p-1.5 text-slate-500 hover:text-ink-900" onClick={() => cambiar(i.id, i.cantidad - 1)}><Minus className="h-3.5 w-3.5" /></button>
                          <span className="w-8 text-center text-sm font-bold">{i.cantidad}</span>
                          <button className="p-1.5 text-slate-500 hover:text-ink-900 disabled:opacity-30" disabled={i.cantidad >= i.stock} onClick={() => cambiar(i.id, i.cantidad + 1)}><Plus className="h-3.5 w-3.5" /></button>
                        </div>
                        <span className="font-bold text-ink-900">{Bs(i.precio * i.cantidad)}</span>
                      </div>
                    </div>
                    <button onClick={() => quitar(i.id)} className="self-start rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
              <div className="border-t bg-slate-50 p-6">
                {negocios.length > 1 && <p className="mb-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Tu carrito tiene productos de {negocios.length} negocios. Se creará un pedido para cada uno.</p>}
                <div className="mb-4 flex items-end justify-between">
                  <span className="text-sm text-slate-500">Total</span>
                  <span className="text-2xl font-extrabold text-ink-900">{Bs(total)}</span>
                </div>
                <button className="btn-primary w-full py-3 text-base" onClick={irCheckout}>Hacer pedido</button>
              </div>
            </>
          )}
        </aside>
      </div>

      <Modal abierto={checkout} onCerrar={() => setCheckout(false)} titulo="Confirmar pedido"
        pie={<>
          <button className="btn-ghost" onClick={() => setCheckout(false)}>Volver</button>
          <button className="btn-primary" disabled={enviar.isPending} onClick={() => enviar.mutate()}>
            {enviar.isPending && <Spinner className="h-4 w-4" />} Enviar pedido · {Bs(total)}
          </button>
        </>}>
        <p className="label">¿Cómo recibes tu pedido?</p>
        <div className="mb-4 grid grid-cols-2 gap-3">
          {([['RECOJO', 'Recojo en tienda', Store], ['DELIVERY', 'Envío a domicilio', Bike]] as const).map(([v, t, I]) => (
            <button key={v} onClick={() => setEntrega(v)} className={clsx('flex items-center gap-3 rounded-2xl p-4 text-left ring-2 transition', entrega === v ? 'bg-brand-50 ring-brand-500' : 'ring-slate-200 hover:ring-slate-300')}>
              <I className="h-5 w-5 text-brand-600" /><span className="text-sm font-semibold">{t}</span>
            </button>
          ))}
        </div>
        {entrega === 'DELIVERY' && (
          <div className="mb-4"><label className="label">Dirección de entrega</label>
            <input className="input" value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Zona, calle y número de casa" /></div>
        )}
        <p className="label">Método de pago</p>
        <div className="mb-4 grid grid-cols-2 gap-3">
          {([['EFECTIVO', 'Efectivo', Wallet], ['QR', 'Pago con QR', QrCode]] as const).map(([v, t, I]) => (
            <button key={v} onClick={() => setPago(v)} className={clsx('flex items-center gap-3 rounded-2xl p-4 text-left ring-2 transition', pago === v ? 'bg-brand-50 ring-brand-500' : 'ring-slate-200 hover:ring-slate-300')}>
              <I className="h-5 w-5 text-brand-600" /><span className="text-sm font-semibold">{t}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label">Teléfono de contacto</label><input className="input" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="7XXXXXXX" /></div>
          <div><label className="label">Nota (opcional)</label><input className="input" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej.: tocar el timbre" /></div>
        </div>
      </Modal>
    </>
  )
}
