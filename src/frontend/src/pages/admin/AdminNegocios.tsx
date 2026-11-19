import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Pencil, Store } from 'lucide-react'
import { toast } from 'sonner'
import { Cargando, Encabezado, Vacio } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { Bs, fecha } from '@/lib/formato'

type N = { id: number; nombre: string; rubro_nombre: string; zona: string; estado: string; creado: string; propietario_nombre: string; propietario_email: string; n_productos: number; ventas_total: string; telefono: string }

export default function AdminNegocios() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['admin-negocios'], queryFn: async () => (await api.get<N[]>('/admin/negocios/')).data })
  const cambiar = useMutation({
    mutationFn: async (x: N) => (await api.patch(`/admin/negocios/${x.id}/`, { estado: x.estado === 'ACTIVO' ? 'SUSPENDIDO' : 'ACTIVO' })).data,
    onSuccess: (x) => { toast.success(`${x.nombre}: ${x.estado === 'ACTIVO' ? 'activado' : 'suspendido'}.`); qc.invalidateQueries({ queryKey: ['admin-negocios'] }) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  return (
    <>
      <Encabezado titulo="Emprendimientos" subtitulo="Negocios registrados en la plataforma. Un negocio suspendido no puede vender ni aparece en la tienda." />
      <div className="card overflow-hidden">
        {isLoading ? <Cargando /> : !data?.length ? <Vacio icono={<Building2 />} titulo="Sin emprendimientos" /> : (
          <div className="overflow-x-auto"><table className="tabla">
            <thead><tr><th>Negocio</th><th>Propietario</th><th>Rubro</th><th className="text-center">Productos</th><th className="text-right">Ventas históricas</th><th>Registro</th><th>Estado</th><th></th></tr></thead>
            <tbody>{data.map((x) => (
              <tr key={x.id}>
                <td><p className="font-semibold">{x.nombre}</p><p className="text-xs text-slate-400">{x.zona}</p></td>
                <td><p>{x.propietario_nombre}</p><p className="text-xs text-slate-400">{x.propietario_email}</p></td>
                <td>{x.rubro_nombre}</td><td className="text-center">{x.n_productos}</td>
                <td className="text-right font-semibold">{Bs(x.ventas_total)}</td><td>{fecha(x.creado)}</td>
                <td><span className={`badge ${x.estado === 'ACTIVO' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{x.estado === 'ACTIVO' ? 'Activo' : 'Suspendido'}</span></td>
                <td className="text-right"><div className="flex justify-end gap-1 whitespace-nowrap">
                  <Link to={`/tienda/negocio/${x.id}`} title="Ver en la tienda" className="btn-ghost btn-sm px-2"><Store className="h-4 w-4" /></Link>
                  <a href={`/django-admin/cuentas/negocio/${x.id}/change/`} target="_blank" rel="noreferrer" title="Editar todos los datos" className="btn-ghost btn-sm px-2"><Pencil className="h-4 w-4" /></a>
                  <button className={x.estado === 'ACTIVO' ? 'btn-ghost btn-sm text-rose-600' : 'btn-primary btn-sm'} onClick={() => cambiar.mutate(x)}>{x.estado === 'ACTIVO' ? 'Suspender' : 'Activar'}</button>
                </div></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  )
}
