import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Gift, KeyRound, QrCode, Save, Share2, ShieldCheck, Store, UserPlus, UserRound, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Encabezado, Spinner } from '@/components/ui'
import { api, descargar, mensajeError } from '@/lib/api'
import { abrirWhatsApp } from '@/lib/whatsapp'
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
              <SubirQR actual={negocio?.qr_pago} />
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
        <DosPasos />
        {!soloCuenta && negocio && <Referidos negocio={negocio} />}
        {!soloCuenta && <Empleados />}
        {!soloCuenta && <MisDatos />}
      </div>
    </>
  )
}


// ------------------------------------------------------------------ QR de cobro del negocio
function SubirQR({ actual }: { actual?: string | null }) {
  const qc = useQueryClient()
  const { recargar } = useAuth()
  const subir = useMutation({
    mutationFn: async (f: File) => { const fd = new FormData(); fd.append('qr_pago', f); return (await api.patch('/mi-negocio/', fd)).data },
    onSuccess: () => { toast.success('QR de cobro guardado. Aparecerá al elegir QR en la venta.'); qc.invalidateQueries({ queryKey: ['mi-negocio'] }); recargar() },
    onError: (e) => toast.error(mensajeError(e)),
  })
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200 sm:col-span-2">
      {actual ? <img src={actual} alt="QR de cobro" className="h-20 w-20 rounded-lg bg-white object-contain ring-1 ring-slate-200" />
        : <div className="grid h-20 w-20 place-items-center rounded-lg bg-white text-slate-300 ring-1 ring-slate-200"><QrCode className="h-10 w-10" /></div>}
      <div className="flex-1">
        <p className="text-sm font-bold text-ink-900">QR de cobro de tu banco</p>
        <p className="text-xs text-slate-500">Descarga el QR fijo desde la app de tu banco y súbelo. Se mostrará al cliente cuando elijas pago con QR.</p>
        <label className="btn-ghost btn-sm mt-2 cursor-pointer">
          {subir.isPending ? <Spinner className="h-4 w-4" /> : <QrCode className="h-4 w-4" />} {actual ? 'Cambiar QR' : 'Subir QR'}
          <input id="input-qr" type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && subir.mutate(e.target.files[0])} />
        </label>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ verificación en dos pasos
function DosPasos() {
  const { usuario, recargar } = useAuth()
  const [conf, setConf] = useState<null | { qr: string; secreto: string }>(null)
  const [codigo, setCodigo] = useState('')
  const [clave, setClave] = useState('')
  const empezar = useMutation({ mutationFn: async () => (await api.get('/auth/2fa/configurar/')).data, onSuccess: (d) => setConf(d), onError: (e) => toast.error(mensajeError(e)) })
  const activar = useMutation({
    mutationFn: async () => (await api.post('/auth/2fa/activar/', { codigo })).data,
    onSuccess: () => { toast.success('Verificación en dos pasos activada.'); setConf(null); setCodigo(''); recargar() },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const desactivar = useMutation({
    mutationFn: async () => (await api.post('/auth/2fa/desactivar/', { codigo, password: clave })).data,
    onSuccess: () => { toast.success('Verificación en dos pasos desactivada.'); setCodigo(''); setClave(''); recargar() },
    onError: (e) => toast.error(mensajeError(e)),
  })
  return (
    <div className="card p-6">
      <h3 className="mb-2 flex items-center gap-2 font-bold"><ShieldCheck className="h-5 w-5 text-brand-500" /> Verificación en dos pasos</h3>
      <p className="text-sm text-slate-500">Además de la contraseña, se pide un código que cambia cada 30 segundos en tu celular. Aunque alguien conozca tu contraseña, no podrá entrar.</p>
      {usuario?.dos_pasos ? (
        <div className="mt-4 space-y-3">
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">Activada en tu cuenta.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input type="password" className="input" placeholder="Tu contraseña" value={clave} onChange={(e) => setClave(e.target.value)} />
            <input className="input" placeholder="Código de 6 dígitos" inputMode="numeric" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </div>
          <button className="btn-ghost btn-sm" disabled={!clave || codigo.length < 6} onClick={() => desactivar.mutate()}>Desactivar</button>
        </div>
      ) : conf ? (
        <div className="mt-4 grid items-center gap-4 sm:grid-cols-[180px_1fr]">
          <img id="qr-2fa" src={conf.qr} alt="Código QR para la aplicación de autenticación" className="h-44 w-44 rounded-xl ring-1 ring-slate-200" />
          <div className="space-y-3 text-sm">
            <p>1. Instala <b>Google Authenticator</b> o <b>Microsoft Authenticator</b> en tu celular.</p>
            <p>2. Escanea este código QR (o escribe la clave <code className="rounded bg-slate-100 px-1 text-xs">{conf.secreto}</code>).</p>
            <p>3. Escribe el código de 6 dígitos que aparece:</p>
            <div className="flex gap-2">
              <input id="codigo-activar-2fa" className="input text-center font-bold tracking-widest" maxLength={6} inputMode="numeric" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} placeholder="000000" />
              <button className="btn-primary" disabled={codigo.length < 6 || activar.isPending} onClick={() => activar.mutate()}>Activar</button>
            </div>
          </div>
        </div>
      ) : (
        <button id="btn-configurar-2fa" className="btn-dark mt-4" disabled={empezar.isPending} onClick={() => empezar.mutate()}><ShieldCheck className="h-4 w-4" /> Activar verificación en dos pasos</button>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ programa de referidos
function Referidos({ negocio }: { negocio: { codigo_referido?: string; meses_gratis?: number; n_referidos?: number; nombre?: string } }) {
  const enlace = `${window.location.origin}/registro?ref=${negocio.codigo_referido}`
  const texto = `Yo uso EmprenD para registrar mis ventas y saber cuánto comprar cada semana. Regístrate con mi código ${negocio.codigo_referido} y los dos ganamos un mes gratis: ${enlace}`
  return (
    <div className="card overflow-hidden">
      <div className="bg-gradient-to-r from-brand-500 to-brand-700 p-6 text-white">
        <h3 className="flex items-center gap-2 font-bold"><Gift className="h-5 w-5" /> Invita y gana</h3>
        <p className="mt-1 text-sm text-white/85">Por cada negocio que se registre con tu código, tú y el nuevo negocio reciben un mes gratis.</p>
      </div>
      <div className="grid gap-4 p-6 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <p className="text-xs font-semibold uppercase text-slate-500">Tu código</p>
          <p id="codigo-propio" className="text-2xl font-extrabold tracking-wider text-ink-900">{negocio.codigo_referido}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-primary btn-sm" onClick={() => abrirWhatsApp(texto)}><Share2 className="h-4 w-4" /> Invitar por WhatsApp</button>
            <button className="btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(enlace); toast.success('Enlace copiado.') }}>Copiar enlace</button>
          </div>
        </div>
        <div className="rounded-2xl bg-slate-50 p-4 text-center ring-1 ring-slate-200">
          <p className="text-3xl font-extrabold text-brand-600">{negocio.meses_gratis ?? 0}</p>
          <p className="text-xs text-slate-500">mes(es) gratis ganados</p>
          <p className="mt-1 text-xs font-semibold text-slate-600">{negocio.n_referidos ?? 0} negocio(s) invitados</p>
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ empleados
type Empleado = { id: number; email: string; nombre: string; apellido: string; telefono: string; is_active: boolean; last_login: string | null }

function Empleados() {
  const qc = useQueryClient()
  const { data: lista } = useQuery({ queryKey: ['empleados'], queryFn: async () => (await api.get<Empleado[]>('/mi-negocio/empleados/')).data })
  const [f, setF] = useState({ nombre: '', apellido: '', email: '', password: '' })
  const crear = useMutation({
    mutationFn: async () => (await api.post('/mi-negocio/empleados/', f)).data,
    onSuccess: () => { toast.success('Empleado creado. Ya puede ingresar con su correo y contraseña.'); setF({ nombre: '', apellido: '', email: '', password: '' }); qc.invalidateQueries({ queryKey: ['empleados'] }) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const cambiar = useMutation({
    mutationFn: async (e: Empleado) => (await api.patch(`/mi-negocio/empleados/${e.id}/`, { is_active: !e.is_active })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['empleados'] }),
    onError: (e) => toast.error(mensajeError(e)),
  })
  return (
    <div className="card p-6 xl:col-span-2">
      <h3 className="mb-2 flex items-center gap-2 font-bold"><Users className="h-5 w-5 text-brand-500" /> Empleados</h3>
      <p className="text-sm text-slate-500">Crea cuentas para quienes te ayudan en el puesto. Pueden vender, atender pedidos y registrar ingresos de mercadería, pero <b>no ven tus costos, ganancias, finanzas ni reportes</b>, y no pueden anular ventas.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-5">
        <input className="input" placeholder="Nombre" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
        <input className="input" placeholder="Apellidos" value={f.apellido} onChange={(e) => setF({ ...f, apellido: e.target.value })} />
        <input className="input" type="email" placeholder="Correo" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input className="input" type="password" placeholder="Contraseña (mín. 8)" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <button className="btn-primary" disabled={!f.nombre || !f.email || f.password.length < 8 || crear.isPending} onClick={() => crear.mutate()}><UserPlus className="h-4 w-4" /> Agregar</button>
      </div>
      <div className="mt-4 divide-y divide-slate-100">
        {!lista?.length && <p className="py-4 text-center text-sm text-slate-400">Todavía no tienes empleados.</p>}
        {lista?.map((e) => (
          <div key={e.id} className="flex items-center gap-3 py-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">{e.nombre[0]}</div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{e.nombre} {e.apellido}</p>
              <p className="text-xs text-slate-500">{e.email} · {e.last_login ? `último ingreso ${new Date(e.last_login).toLocaleDateString('es-BO')}` : 'aún no ingresó'}</p>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${e.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{e.is_active ? 'Activo' : 'Inactivo'}</span>
            <button className="btn-ghost btn-sm" onClick={() => cambiar.mutate(e)}>{e.is_active ? 'Desactivar' : 'Activar'}</button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ mis datos
function MisDatos() {
  const [cargando, setCargando] = useState(false)
  return (
    <div className="card p-6 xl:col-span-2">
      <h3 className="mb-2 flex items-center gap-2 font-bold"><Download className="h-5 w-5 text-brand-500" /> Tus datos son tuyos</h3>
      <p className="text-sm text-slate-500">Descarga en cualquier momento toda la información de tu negocio: productos, ventas, movimientos, pedidos, gastos y predicciones. Viene en archivos que se abren con Excel. Además, el sistema guarda una copia de seguridad automática todos los días.</p>
      <button id="btn-exportar" className="btn-dark mt-4" disabled={cargando}
        onClick={async () => { setCargando(true); try { await descargar('/mi-negocio/exportar/', 'emprend_mis_datos.zip'); toast.success('Descarga lista.') } catch (e) { toast.error(mensajeError(e)) } finally { setCargando(false) } }}>
        {cargando ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" />} Descargar todos mis datos
      </button>
    </div>
  )
}
