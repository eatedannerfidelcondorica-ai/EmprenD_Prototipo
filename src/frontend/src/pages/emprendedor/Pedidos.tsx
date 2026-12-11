import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { Bike, ClipboardList, MessageCircle, Phone, Store } from 'lucide-react'
import { abrirWhatsApp } from '@/lib/whatsapp'
import { useAuth } from '@/lib/auth'
import { useState } from 'react'
import { toast } from 'sonner'
import { Cargando, Encabezado, ImagenProducto, Vacio } from '@/components/ui'
import { api, mensajeError, type Pagina } from '@/lib/api'
import { Bs, ESTADO_PEDIDO, fecha } from '@/lib/formato'
import type { Pedido } from '../comprador/MisPedidos'

const SIGUIENTE: Record<string, { estado: string; t: string }[]> = {
  PENDIENTE: [{ estado: 'CONFIRMADO', t: 'Confirmar' }, { estado: 'CANCELADO', t: 'Rechazar' }],
  CONFIRMADO: [{ estado: 'EN_CAMINO', t: 'Enviar' }, { estado: 'ENTREGADO', t: 'Marcar entregado' }, { estado: 'CANCELADO', t: 'Cancelar' }],
  EN_CAMINO: [{ estado: 'ENTREGADO', t: 'Marcar entregado' }],
}

export default function Pedidos() {
  const { usuario } = useAuth()
  const qc = useQueryClient()
  const [filtro, setFiltro] = useState('')
  const { data, isLoading } = useQuery({ queryKey: ['pedidos', filtro], queryFn: async () => (await api.get<Pagina<Pedido>>('/pedidos/', { params: { estado: filtro || undefined } })).data, refetchInterval: 30000 })
  const cambiar = useMutation({
    mutationFn: async ({ id, estado }: { id: number; estado: string }) => (await api.post(`/pedidos/${id}/estado/`, { estado })).data,
    onSuccess: (p) => { toast.success(p.estado === 'ENTREGADO' ? 'Pedido entregado: se registró la venta y se actualizó el stock.' : `Pedido ${p.estado_nombre.toLowerCase()}.`); ['pedidos', 'panel', 'contadores', 'ventas', 'productos-venta'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })) },
    onError: (e) => toast.error(mensajeError(e)),
  })

  return (
    <>
      <Encabezado titulo="Pedidos en línea" subtitulo="Pedidos que los compradores hicieron desde la tienda EmprenD." />
      <div className="mb-4 flex flex-wrap gap-2">
        {['', 'PENDIENTE', 'CONFIRMADO', 'EN_CAMINO', 'ENTREGADO', 'CANCELADO'].map((e) => (
          <button key={e} onClick={() => setFiltro(e)} className={clsx('rounded-full px-4 py-2 text-sm font-semibold', filtro === e ? 'bg-ink-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>{e ? ESTADO_PEDIDO[e].txt : 'Todos'}</button>
        ))}
      </div>
      {isLoading ? <Cargando /> : !data?.results.length ? <div className="card"><Vacio icono={<ClipboardList />} titulo="No hay pedidos" texto="Cuando un comprador haga un pedido aparecerá aquí y recibirás una alerta." /></div> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.results.map((p) => (
            <div key={p.id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between">
                <div><p className="font-bold text-ink-900">Pedido #{p.id}</p><p className="text-xs text-slate-500">{fecha(p.fecha, true)}</p></div>
                <span className={`badge ${ESTADO_PEDIDO[p.estado].cls}`}>{p.estado_nombre}</span>
              </div>
              <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
                <p className="font-semibold">{p.comprador_nombre}</p>
                <p className="flex items-center gap-1.5 text-slate-500"><Phone className="h-3.5 w-3.5" /> {p.telefono_contacto || '—'}
                  {p.telefono_contacto && <button className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-2 py-1 text-[11px] font-bold text-white" title="Avisar al cliente por WhatsApp"
                    onClick={() => abrirWhatsApp(`Hola ${p.comprador_nombre}, le escribe ${usuario?.negocio_nombre ?? 'su tienda'} por su pedido #${p.id} (Bs ${p.total}). Estado: ${p.estado_nombre}.${p.tipo_entrega === 'DELIVERY' ? ' Se lo enviaremos a: ' + p.direccion_entrega + '.' : ' Puede recogerlo en la tienda.'} ¡Gracias por su compra!`, p.telefono_contacto)}>
                    <MessageCircle className="h-3 w-3" /> Avisar</button>}</p>
                <p className="mt-1 flex items-center gap-1.5 text-slate-600">{p.tipo_entrega === 'DELIVERY' ? <><Bike className="h-3.5 w-3.5" /> Envío: {p.direccion_entrega}</> : <><Store className="h-3.5 w-3.5" /> Recojo en tienda</>} · {p.metodo_pago === 'QR' ? 'Pago QR' : 'Efectivo'}</p>
                {p.nota && <p className="mt-1 text-xs italic text-slate-500">“{p.nota}”</p>}
              </div>
              <ul className="mt-3 flex-1 space-y-1 text-sm">
                {p.detalles.map((d) => <li key={d.producto} className="flex justify-between"><span className="flex items-center gap-2"><ImagenProducto foto={d.foto} emoji={d.emoji} id={d.producto} className="h-7 w-7 text-sm" redondo="rounded-md" />{d.cantidad} × {d.producto_nombre}</span><span>{Bs(d.subtotal)}</span></li>)}
              </ul>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <span className="text-lg font-extrabold">{Bs(p.total)}</span>
                <div className="flex gap-2">
                  {(SIGUIENTE[p.estado] ?? []).map((s) => (
                    <button key={s.estado} disabled={cambiar.isPending} onClick={() => cambiar.mutate({ id: p.id, estado: s.estado })}
                      className={s.estado === 'CANCELADO' ? 'btn-ghost btn-sm text-rose-600' : 'btn-primary btn-sm'}>{s.t}</button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
