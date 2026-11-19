import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Cargando, Encabezado, Paginacion } from '@/components/ui'
import { api, mensajeError, type Pagina } from '@/lib/api'
import type { Usuario } from '@/lib/auth'
import { fecha } from '@/lib/formato'

type U = Usuario & { is_active: boolean; date_joined: string; last_login: string | null }
const ROL: Record<string, string> = { ADMINISTRADOR: 'bg-ink-900 text-white', EMPRENDEDOR: 'bg-brand-100 text-brand-700', COMPRADOR: 'bg-amber-100 text-amber-800' }

export default function AdminUsuarios() {
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [rol, setRol] = useState('')
  const [pagina, setPagina] = useState(1)
  const { data, isLoading } = useQuery({ queryKey: ['admin-usuarios', q, rol, pagina], queryFn: async () => (await api.get<Pagina<U>>('/admin/usuarios/', { params: { q: q || undefined, rol: rol || undefined, page: pagina } })).data, placeholderData: keepPreviousData })
  const cambiar = useMutation({
    mutationFn: async (u: U) => (await api.patch(`/admin/usuarios/${u.id}/`, { is_active: !u.is_active })).data,
    onSuccess: (u) => { toast.success(`Cuenta de ${u.nombre} ${u.is_active ? 'activada' : 'desactivada'}.`); qc.invalidateQueries({ queryKey: ['admin-usuarios'] }) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  return (
    <>
      <Encabezado titulo="Usuarios" subtitulo="Cuentas de administradores, emprendedores y compradores." />
      <div className="card mb-4 flex flex-wrap gap-3 p-4">
        <div className="relative min-w-[240px] flex-1"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-10" placeholder="Buscar por nombre o correo" value={q} onChange={(e) => { setQ(e.target.value); setPagina(1) }} /></div>
        <select className="input w-auto" value={rol} onChange={(e) => { setRol(e.target.value); setPagina(1) }}><option value="">Todos los roles</option><option value="ADMINISTRADOR">Administradores</option><option value="EMPRENDEDOR">Emprendedores</option><option value="COMPRADOR">Compradores</option></select>
      </div>
      <div className="card overflow-hidden">
        {isLoading ? <Cargando /> : (
          <>
            <div className="overflow-x-auto"><table className="tabla">
              <thead><tr><th>Usuario</th><th>Rol</th><th>Negocio</th><th>Registro</th><th>Último acceso</th><th>Estado</th><th></th></tr></thead>
              <tbody>{data?.results.map((u) => (
                <tr key={u.id}>
                  <td><p className="font-semibold">{u.nombre} {u.apellido}</p><p className="text-xs text-slate-400">{u.email}</p></td>
                  <td><span className={`badge ${ROL[u.rol]}`}>{u.rol.toLowerCase()}</span></td>
                  <td className="text-slate-600">{u.negocio_nombre ?? '—'}</td>
                  <td>{fecha(u.date_joined)}</td><td>{u.last_login ? fecha(u.last_login, true) : '—'}</td>
                  <td><span className={`badge ${u.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{u.is_active ? 'Activo' : 'Inactivo'}</span></td>
                  <td className="text-right"><div className="flex justify-end gap-1.5">
                    <a href={`/django-admin/cuentas/usuario/${u.id}/change/`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">Editar</a>
                    {u.rol !== 'ADMINISTRADOR' && <button className="btn-ghost btn-sm" onClick={() => cambiar.mutate(u)}>{u.is_active ? 'Desactivar' : 'Activar'}</button>}
                  </div></td>
                </tr>))}</tbody>
            </table></div>
            <Paginacion pagina={pagina} total={data?.count ?? 0} onCambiar={setPagina} />
          </>
        )}
      </div>
    </>
  )
}
