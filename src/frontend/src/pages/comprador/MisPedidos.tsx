import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bike, MessageCircle, Package, Phone, Store } from 'lucide-react'
import { abrirWhatsApp } from '@/lib/whatsapp'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Cargando, ImagenProducto, Vacio } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { Bs, ESTADO_PEDIDO, fecha } from '@/lib/formato'

export type Pedido = {
  id: number; fecha: string; estado: string; estado_nombre: string; tipo_entrega: string; direccion_entrega: string; metodo_pago: string
  telefono_contacto: string; nota: string; total: string; comprador_nombre: string; comprador_email: string; negocio: number
  negocio_nombre: string; negocio_telefono: string
  detalles: { producto: number; producto_nombre: string; emoji: string; foto: string | null; cantidad: number; precio_unitario: string; subtotal: string }[]
}

const PASOS = ['PENDIENTE', 'CONFIRMADO', 'EN_CAMINO', 'ENTREGADO']

export default function MisPedidos() {
  const { usuario } = useAuth()
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['mis-pedidos'], queryFn: async () => (await api.get<Pedido[]>('/mis-pedidos/')).data, refetchInterval: 30000 })
  const cancelar = useMutation({
    mutationFn: async (id: number) => (await api.post(`/mis-pedidos/${id}/cancelar/`)).data,
    onSuccess: () => { toast.success('Pedido cancelado.'); qc.invalidateQueries({ queryKey: ['mis-pedidos'] }) },
    onError: (e) => toast.error(mensajeError(e)),
  })

  return (
    <div className="mx-auto max-w-5xl px-5 pb-16 pt-28">
      <h1 className="text-3xl font-extrabold text-ink-900">Mis pedidos</h1>
      <p className="mt-1 text-slate-500">Hola {usuario?.nombre}, aquí puedes seguir el estado de tus compras.</p>
      <div className="mt-8 space-y-4">
        {isLoading ? <Cargando /> : !data?.length ? (
          <div className="card"><Vacio icono="🛍️" titulo="Todavía no hiciste pedidos" texto="Explora la tienda y compra a los emprendimientos de tu zona." accion={<Link to="/tienda" className="btn-primary">Ir a la tienda</Link>} /></div>
        ) : data.map((p) => {
          const paso = PASOS.indexOf(p.estado)
          return (
            <div key={p.id} className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-6 py-4">
                <div>
                  <p className="font-bold text-ink-900">Pedido #{p.id} · {p.negocio_nombre}</p>
                  <p className="text-xs text-slate-500">{fecha(p.fecha, true)}</p>
                </div>
                <span className={`badge ${ESTADO_PEDIDO[p.estado]?.cls}`}>{p.estado_nombre}</span>
              </div>
              <div className="grid gap-6 p-6 md:grid-cols-[1fr_260px]">
                <div>
                  {p.estado !== 'CANCELADO' && (
                    <div className="mb-5 flex items-center gap-2">
                      {PASOS.map((s, i) => (
                        <div key={s} className="flex flex-1 flex-col gap-1.5">
                          <div className={`h-1.5 rounded-full ${i <= paso ? 'bg-brand-500' : 'bg-slate-200'}`} />
                          <span className={`text-[11px] font-semibold ${i <= paso ? 'text-brand-700' : 'text-slate-400'}`}>{ESTADO_PEDIDO[s].txt}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <ul className="space-y-2">
                    {p.detalles.map((d) => (
                      <li key={d.producto} className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2"><ImagenProducto foto={d.foto} emoji={d.emoji} id={d.producto} className="h-8 w-8 text-base" redondo="rounded-lg" />{d.cantidad} × {d.producto_nombre}</span>
                        <span className="font-semibold">{Bs(d.subtotal)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2 rounded-2xl bg-slate-50 p-4 text-sm">
                  <p className="flex items-center gap-2">{p.tipo_entrega === 'DELIVERY' ? <Bike className="h-4 w-4" /> : <Store className="h-4 w-4" />} {p.tipo_entrega === 'DELIVERY' ? `Envío: ${p.direccion_entrega}` : 'Recojo en tienda'}</p>
                  <p className="flex items-center gap-2"><Package className="h-4 w-4" /> Pago: {p.metodo_pago === 'QR' ? 'QR' : 'Efectivo'}</p>
                  {p.negocio_telefono && <p className="flex items-center gap-2"><Phone className="h-4 w-4" /> Negocio: {p.negocio_telefono}
                    <button className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-2 py-1 text-[11px] font-bold text-white" onClick={() => abrirWhatsApp(`Hola ${p.negocio_nombre}, le escribo por mi pedido #${p.id} en EmprenD.`, p.negocio_telefono)}>
                      <MessageCircle className="h-3 w-3" /> WhatsApp</button></p>}
                  <p className="pt-2 text-lg font-extrabold text-ink-900">Total {Bs(p.total)}</p>
                  {p.estado === 'PENDIENTE' && <button className="btn-ghost btn-sm w-full" onClick={() => cancelar.mutate(p.id)}>Cancelar pedido</button>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
