import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { Bell, Brain, Check, ClipboardList, PackagePlus, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Cargando, Encabezado, ImagenProducto, Vacio } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { fecha } from '@/lib/formato'

type Alerta = {
  id: number; tipo: string; tipo_nombre: string; mensaje: string; cantidad_sugerida: number; estado: string; creada: string
  producto: number | null; producto_nombre: string; producto_emoji: string; producto_foto: string | null; stock_actual: number | null
}
const ICONO: Record<string, { i: typeof Bell; c: string }> = {
  STOCK_MINIMO: { i: Bell, c: 'bg-rose-100 text-rose-600' }, REPOSICION: { i: Brain, c: 'bg-violet-100 text-violet-600' }, PEDIDO: { i: ClipboardList, c: 'bg-sky-100 text-sky-600' },
}

export default function Alertas() {
  const qc = useQueryClient()
  const [estado, setEstado] = useState('PENDIENTE')
  const { data, isLoading } = useQuery({ queryKey: ['alertas', estado], queryFn: async () => (await api.get<Alerta[]>('/alertas/', { params: { estado } })).data })
  const marcar = useMutation({
    mutationFn: async ({ id, e }: { id: number; e: string }) => (await api.patch(`/alertas/${id}/`, { estado: e })).data,
    onSuccess: () => { ['alertas', 'contadores', 'panel'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })) },
    onError: (e) => toast.error(mensajeError(e)),
  })

  return (
    <>
      <Encabezado titulo="Alertas" subtitulo="Avisos de stock mínimo, reposición sugerida por el modelo y pedidos nuevos." />
      <div className="mb-4 flex gap-2">
        {[['PENDIENTE', 'Pendientes'], ['ATENDIDA', 'Atendidas'], ['DESCARTADA', 'Descartadas'], ['TODAS', 'Todas']].map(([v, t]) => (
          <button key={v} onClick={() => setEstado(v)} className={clsx('rounded-full px-4 py-2 text-sm font-semibold', estado === v ? 'bg-ink-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200')}>{t}</button>
        ))}
      </div>
      {isLoading ? <Cargando /> : !data?.length ? <div className="card"><Vacio icono="✅" titulo="No hay alertas" texto="Todo está en orden por ahora." /></div> : (
        <div className="space-y-3">
          {data.map((a) => {
            const I = ICONO[a.tipo] ?? ICONO.STOCK_MINIMO
            return (
              <div key={a.id} className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                {a.producto ? <ImagenProducto foto={a.producto_foto} emoji={a.producto_emoji} id={a.producto} className="h-12 w-12 text-2xl" redondo="rounded-2xl" /> : <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${I.c}`}><I.i className="h-5 w-5" /></div>}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="badge bg-slate-100 text-slate-600">{a.tipo_nombre}</span><span className="text-xs text-slate-400">{fecha(a.creada, true)}</span></div>
                  <p className="mt-1 text-sm text-ink-900">{a.mensaje}</p>
                </div>
                {a.estado === 'PENDIENTE' && (
                  <div className="flex shrink-0 gap-2">
                    {a.producto && a.tipo !== 'PEDIDO' && <Link to={`/panel/inventario?producto=${a.producto}&cantidad=${a.cantidad_sugerida}`} className="btn-primary btn-sm"><PackagePlus className="h-4 w-4" /> Reponer {a.cantidad_sugerida}</Link>}
                    {a.tipo === 'PEDIDO' && <Link to="/panel/pedidos" className="btn-primary btn-sm">Ver pedido</Link>}
                    <button className="btn-ghost btn-sm" onClick={() => marcar.mutate({ id: a.id, e: 'ATENDIDA' })} title="Marcar atendida"><Check className="h-4 w-4" /></button>
                    <button className="btn-ghost btn-sm" onClick={() => marcar.mutate({ id: a.id, e: 'DESCARTADA' })} title="Descartar"><X className="h-4 w-4" /></button>
                  </div>
                )}
                {a.estado !== 'PENDIENTE' && <span className="badge bg-slate-100 text-slate-500">{a.estado.toLowerCase()}</span>}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
