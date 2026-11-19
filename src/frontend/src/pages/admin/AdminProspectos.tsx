import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Inbox, Mail, Phone } from 'lucide-react'
import { Cargando, Encabezado, Vacio } from '@/components/ui'
import { api, type Pagina } from '@/lib/api'
import { fecha } from '@/lib/formato'

type P = { id: number; nombre: string; correo: string; telefono: string; nombre_negocio: string; mensaje: string; atendido: boolean; fecha: string }

export default function AdminProspectos() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['prospectos'], queryFn: async () => (await api.get<Pagina<P>>('/admin/prospectos/')).data })
  const marcar = useMutation({ mutationFn: async (p: P) => api.patch(`/admin/prospectos/${p.id}/`, { atendido: !p.atendido }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['prospectos'] }); qc.invalidateQueries({ queryKey: ['panel-admin'] }) } })
  return (
    <>
      <Encabezado titulo="Prospectos" subtitulo="Personas que dejaron sus datos en el formulario de la página principal." />
      {isLoading ? <Cargando /> : !data?.results.length ? <div className="card"><Vacio icono={<Inbox />} titulo="Sin contactos todavía" /></div> : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.results.map((p) => (
            <div key={p.id} className={`card p-5 ${p.atendido ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between">
                <div><p className="font-bold">{p.nombre}</p><p className="text-sm text-slate-500">{p.nombre_negocio || 'Sin negocio indicado'}</p></div>
                <span className="text-xs text-slate-400">{fecha(p.fecha, true)}</span>
              </div>
              {p.mensaje && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{p.mensaje}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                <a href={`mailto:${p.correo}`} className="flex items-center gap-1.5 text-brand-700 hover:underline"><Mail className="h-4 w-4" /> {p.correo}</a>
                {p.telefono && <span className="flex items-center gap-1.5 text-slate-600"><Phone className="h-4 w-4" /> {p.telefono}</span>}
                <button className="btn-ghost btn-sm ml-auto" onClick={() => marcar.mutate(p)}>{p.atendido ? 'Marcar pendiente' : 'Marcar atendido'}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
