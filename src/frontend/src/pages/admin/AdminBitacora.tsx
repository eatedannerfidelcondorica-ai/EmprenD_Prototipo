import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Cargando, Encabezado, Paginacion } from '@/components/ui'
import { api, type Pagina } from '@/lib/api'
import { fecha } from '@/lib/formato'

type B = { id: number; usuario_email: string; accion: string; entidad: string; entidad_id: string; detalle: string; ip: string | null; fecha: string }

export default function AdminBitacora() {
  const [pagina, setPagina] = useState(1)
  const { data, isLoading } = useQuery({ queryKey: ['bitacora', pagina], queryFn: async () => (await api.get<Pagina<B>>('/admin/bitacora/', { params: { page: pagina } })).data, placeholderData: keepPreviousData })
  return (
    <>
      <Encabezado titulo="Bitácora de seguridad" subtitulo="Registro de inicios de sesión y acciones importantes (control 8.15 de ISO/IEC 27002)." />
      <div className="card overflow-hidden">
        {isLoading ? <Cargando /> : (
          <>
            <div className="overflow-x-auto"><table className="tabla">
              <thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Detalle</th><th>IP</th></tr></thead>
              <tbody>{data?.results.map((b) => (
                <tr key={b.id}>
                  <td className="whitespace-nowrap">{fecha(b.fecha, true)}</td><td>{b.usuario_email || '—'}</td>
                  <td><span className={`badge ${b.accion.includes('FALLIDO') ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{b.accion}</span></td>
                  <td className="text-slate-600">{b.entidad} {b.entidad_id && `#${b.entidad_id}`}</td>
                  <td className="max-w-[300px] truncate text-slate-500">{b.detalle}</td><td className="text-xs text-slate-400">{b.ip}</td>
                </tr>))}</tbody>
            </table></div>
            <Paginacion pagina={pagina} total={data?.count ?? 0} onCambiar={setPagina} />
          </>
        )}
      </div>
    </>
  )
}
