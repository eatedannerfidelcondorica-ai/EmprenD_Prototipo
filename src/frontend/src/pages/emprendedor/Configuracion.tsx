import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Save, Store, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Encabezado, Spinner } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { useAuth } from '@/lib/auth'

import { RUBROS } from '@/config'

export default function Configuracion({ soloCuenta = false }: { soloCuenta?: boolean }) {
  const { usuario, recargar } = useAuth()
  const qc = useQueryClient()
  const { data: negocio } = useQuery({ queryKey: ['mi-negocio'], queryFn: async () => (await api.get('/mi-negocio/')).data, enabled: !soloCuenta })
  const [n, setN] = useState<Record<string, string | boolean>>({})
  const [p, setP] = useState({ nombre: '', apellido: '', telefono: '' })
  const [pw, setPw] = useState({ actual: '', nueva: '', repetir: '' })
  useEffect(() => { if (negocio) setN(negocio) }, [negocio])
  useEffect(() => { if (usuario) setP({ nombre: usuario.nombre, apellido: usuario.apellido, telefono: usuario.telefono }) }, [usuario])

  const gNeg = useMutation({
    mutationFn: async () => {
      const { nombre, rubro, descripcion, direccion, zona, ciudad, telefono, horario, acepta_delivery } = n
      return (await api.patch('/mi-negocio/', { nombre, rubro, descripcion, direccion, zona, ciudad, telefono, horario, acepta_delivery })).data
    },
    onSuccess: () => { toast.success('Datos del negocio guardados.'); qc.invalidateQueries({ queryKey: ['mi-negocio'] }); recargar() },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const gPerfil = useMutation({ mutationFn: async () => (await api.patch('/auth/me/', p)).data, onSuccess: () => { toast.success('Perfil actualizado.'); recargar() }, onError: (e) => toast.error(mensajeError(e)) })
  const gPw = useMutation({
    mutationFn: async () => { if (pw.nueva !== pw.repetir) throw new Error('rep'); return (await api.post('/auth/cambiar-password/', { actual: pw.actual, nueva: pw.nueva })).data },
    onSuccess: () => { toast.success('Contraseña actualizada.'); setPw({ actual: '', nueva: '', repetir: '' }) },
    onError: (e) => toast.error((e as Error).message === 'rep' ? 'Las contraseñas nuevas no coinciden.' : mensajeError(e)),
  })
  const campo = (k: string, t: string, ph = '') => <div><label className="label">{t}</label><input className="input" value={String(n[k] ?? '')} placeholder={ph} onChange={(e) => setN({ ...n, [k]: e.target.value })} /></div>

  return (
    <>
      <Encabezado titulo={soloCuenta ? 'Mi cuenta' : 'Configuración'} subtitulo="Datos de tu cuenta y de tu emprendimiento." />
      <div className="grid gap-6 xl:grid-cols-2">
        {!soloCuenta && (
          <div className="card p-6 xl:row-span-2">
            <h3 className="mb-5 flex items-center gap-2 font-bold"><Store className="h-5 w-5 text-brand-500" /> Mi negocio</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {campo('nombre', 'Nombre del negocio')}
              <div><label className="label">Rubro</label><select className="input" value={String(n.rubro ?? '')} onChange={(e) => setN({ ...n, rubro: e.target.value })}>{RUBROS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
              <div className="sm:col-span-2"><label className="label">Descripción (se muestra en la tienda)</label><textarea rows={3} className="input" value={String(n.descripcion ?? '')} onChange={(e) => setN({ ...n, descripcion: e.target.value })} /></div>
              {campo('direccion', 'Dirección')}{campo('zona', 'Zona')}{campo('ciudad', 'Ciudad')}{campo('telefono', 'Teléfono / WhatsApp')}
              <div className="sm:col-span-2">{campo('horario', 'Horario de atención')}</div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-brand-500" checked={!!n.acepta_delivery} onChange={(e) => setN({ ...n, acepta_delivery: e.target.checked })} /> Realizo envíos a domicilio</label>
            </div>
            <button className="btn-primary mt-6" disabled={gNeg.isPending} onClick={() => gNeg.mutate()}>{gNeg.isPending ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />} Guardar negocio</button>
          </div>
        )}
        <div className="card p-6">
          <h3 className="mb-5 flex items-center gap-2 font-bold"><UserRound className="h-5 w-5 text-brand-500" /> Mi perfil</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Nombre</label><input className="input" value={p.nombre} onChange={(e) => setP({ ...p, nombre: e.target.value })} /></div>
            <div><label className="label">Apellidos</label><input className="input" value={p.apellido} onChange={(e) => setP({ ...p, apellido: e.target.value })} /></div>
            <div><label className="label">Celular</label><input className="input" value={p.telefono} onChange={(e) => setP({ ...p, telefono: e.target.value })} /></div>
            <div><label className="label">Correo</label><input className="input bg-slate-50" value={usuario?.email ?? ''} disabled /></div>
          </div>
          <button className="btn-primary mt-6" disabled={gPerfil.isPending} onClick={() => gPerfil.mutate()}><Save className="h-4 w-4" /> Guardar perfil</button>
        </div>
        <div className="card p-6">
          <h3 className="mb-5 flex items-center gap-2 font-bold"><KeyRound className="h-5 w-5 text-brand-500" /> Cambiar contraseña</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><label className="label">Actual</label><input type="password" className="input" value={pw.actual} onChange={(e) => setPw({ ...pw, actual: e.target.value })} /></div>
            <div><label className="label">Nueva</label><input type="password" className="input" value={pw.nueva} onChange={(e) => setPw({ ...pw, nueva: e.target.value })} /></div>
            <div><label className="label">Repetir</label><input type="password" className="input" value={pw.repetir} onChange={(e) => setPw({ ...pw, repetir: e.target.value })} /></div>
          </div>
          <button className="btn-dark mt-6" disabled={!pw.actual || !pw.nueva || gPw.isPending} onClick={() => gPw.mutate()}>Actualizar contraseña</button>
        </div>
      </div>
    </>
  )
}
