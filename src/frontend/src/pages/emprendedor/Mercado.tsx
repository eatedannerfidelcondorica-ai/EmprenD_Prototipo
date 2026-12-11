import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { ArrowDownRight, ArrowUpRight, CalendarDays, Check, Equal, Share2, Tags, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Cargando, Encabezado, ImagenProducto } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { Bs } from '@/lib/formato'
import { abrirWhatsApp, urlTiendaNegocio } from '@/lib/whatsapp'

type Comparacion = {
  disponible: boolean; grupo: string; detalle?: string; n_negocios?: number
  crecimiento_semana?: { mio: number | null; mediana_grupo: number | null }
  ticket_promedio?: { mio: number; mediana_grupo: number | null }
  posicion_ventas_30d?: number | null; mensajes?: string[]
}
type Precio = {
  producto_id: number; nombre: string; emoji: string; foto: string | null; precio_actual: number; costo: number; margen_pct: number
  ventas_4_semanas: number; precio_sugerido: number; cambio_pct: number; precio_referencia_mercado: number | null; motivo: string
}
type Evento = { fecha: string; nombre: string; tipo: string }

const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(1)} %`)

export default function Mercado() {
  const qc = useQueryClient()
  const { usuario } = useAuth()
  const { data: comp, isLoading: c1 } = useQuery({ queryKey: ['comparacion'], queryFn: async () => (await api.get<Comparacion>('/analitica/comparacion/')).data })
  const { data: precios, isLoading: c2 } = useQuery({ queryKey: ['precios'], queryFn: async () => (await api.get<{ productos: Precio[]; nota: string }>('/precios-sugeridos/')).data })
  const { data: eventos } = useQuery({ queryKey: ['eventos'], queryFn: async () => (await api.get<Evento[]>('/analitica/eventos/')).data })
  const aplicar = useMutation({
    mutationFn: async (p: Precio) => (await api.post('/precios-sugeridos/aplicar/', { producto_id: p.producto_id, precio: p.precio_sugerido })).data,
    onSuccess: (d) => { toast.success(d.detalle); ['precios', 'productos', 'productos-venta'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const cambios = (precios?.productos ?? []).filter((p) => p.cambio_pct !== 0)
  const iguales = (precios?.productos ?? []).filter((p) => p.cambio_pct === 0)

  return (
    <>
      <Encabezado titulo="Precios y mercado" subtitulo="Compara tu negocio con otros de forma anónima y revisa qué precios conviene ajustar."
        acciones={usuario?.negocio_id ? (
          <button className="btn-ghost" onClick={() => abrirWhatsApp(`Mira los productos de ${usuario.negocio_nombre} y haz tu pedido aquí: ${urlTiendaNegocio(usuario.negocio_id!)}`)}>
            <Share2 className="h-4 w-4" /> Compartir mi tienda por WhatsApp
          </button>) : undefined} />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-2">
          <h3 className="mb-1 flex items-center gap-2 font-bold"><Users className="h-5 w-5 text-brand-500" /> ¿Cómo vas frente a otros negocios?</h3>
          <p className="mb-4 text-xs text-slate-500">Comparación anónima: nunca se muestran nombres ni ventas de otros negocios, solo valores del grupo.</p>
          {c1 ? <Cargando /> : !comp?.disponible ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{comp?.detalle}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">Crecimiento de la semana</p>
                  <p className="text-2xl font-extrabold text-ink-900">{pct(comp.crecimiento_semana?.mio)}</p>
                  <p className="text-xs text-slate-500">grupo: {pct(comp.crecimiento_semana?.mediana_grupo)}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">Ticket promedio (30 días)</p>
                  <p className="text-2xl font-extrabold text-ink-900">{Bs(comp.ticket_promedio?.mio)}</p>
                  <p className="text-xs text-slate-500">grupo: {comp.ticket_promedio?.mediana_grupo ? Bs(comp.ticket_promedio.mediana_grupo) : '—'}</p>
                </div>
                <div className="rounded-2xl bg-brand-50 p-4">
                  <p className="text-xs font-semibold text-brand-700">Tus ventas de 30 días superan al</p>
                  <p className="text-2xl font-extrabold text-brand-700">{comp.posicion_ventas_30d ?? '—'} %</p>
                  <p className="text-xs text-brand-700">de {comp.n_negocios} {comp.grupo}</p>
                </div>
              </div>
              <ul className="mt-4 space-y-1.5 text-sm text-slate-700">
                {comp.mensajes?.map((m) => <li key={m} className="flex gap-2"><span className="text-brand-500">•</span>{m}</li>)}
              </ul>
            </>
          )}
        </div>

        <div className="card p-6">
          <h3 className="mb-1 flex items-center gap-2 font-bold"><CalendarDays className="h-5 w-5 text-brand-500" /> Calendario alteño</h3>
          <p className="mb-3 text-xs text-slate-500">Fechas que el modelo tiene en cuenta para predecir tus ventas.</p>
          <ul className="space-y-2">
            {(eventos ?? []).slice(0, 7).map((e) => (
              <li key={e.fecha + e.nombre} className="flex items-center gap-3 text-sm">
                <span className="w-16 shrink-0 rounded-lg bg-slate-100 py-1 text-center text-xs font-bold text-slate-600">{new Date(`${e.fecha}T12:00`).toLocaleDateString('es-BO', { day: '2-digit', month: 'short' })}</span>
                <span className="flex-1 font-semibold text-ink-900">{e.nombre}</span>
                <span className="text-[10px] uppercase text-slate-400">{e.tipo.toLowerCase()}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="border-b border-slate-100 p-6">
          <h3 className="flex items-center gap-2 font-bold"><Tags className="h-5 w-5 text-brand-500" /> Precios sugeridos</h3>
          <p className="mt-1 text-sm text-slate-500">{precios?.nota}</p>
        </div>
        {c2 ? <Cargando /> : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead><tr><th>Producto</th><th className="text-center">Precio actual</th><th className="text-center">Margen</th><th className="text-center">Ventas 4 sem.</th><th className="text-center">Otros negocios</th><th className="text-center">Sugerido</th><th>Motivo</th><th></th></tr></thead>
              <tbody>
                {[...cambios, ...iguales].map((p) => {
                  const I = p.cambio_pct > 0 ? ArrowUpRight : p.cambio_pct < 0 ? ArrowDownRight : Equal
                  return (
                    <tr key={p.producto_id}>
                      <td><div className="flex items-center gap-3"><ImagenProducto foto={p.foto} emoji={p.emoji} id={p.producto_id} className="h-10 w-10 text-xl" /><span className="font-semibold">{p.nombre}</span></div></td>
                      <td className="text-center">{Bs(p.precio_actual)}</td>
                      <td className="text-center text-slate-600">{p.margen_pct} %</td>
                      <td className="text-center">{p.ventas_4_semanas}</td>
                      <td className="text-center text-slate-500">{p.precio_referencia_mercado ? Bs(p.precio_referencia_mercado) : '—'}</td>
                      <td className="text-center">
                        <span className={clsx('inline-flex items-center gap-1 whitespace-nowrap font-extrabold', p.cambio_pct > 0 ? 'text-emerald-600' : p.cambio_pct < 0 ? 'text-rose-600' : 'text-slate-500')}>
                          <I className="h-4 w-4" />{Bs(p.precio_sugerido)}
                        </span>
                        {p.cambio_pct !== 0 && <p className="text-[11px] text-slate-400">{pct(p.cambio_pct)}</p>}
                      </td>
                      <td className="max-w-xs text-xs leading-snug text-slate-600">{p.motivo}</td>
                      <td className="text-right">{p.cambio_pct !== 0 && (
                        <button className="btn-ghost btn-sm" disabled={aplicar.isPending} onClick={() => aplicar.mutate(p)}><Check className="h-3.5 w-3.5" /> Aplicar</button>
                      )}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
