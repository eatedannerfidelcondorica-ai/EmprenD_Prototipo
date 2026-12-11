import clsx from 'clsx'
import { ArrowLeft, ShoppingBag, Store, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Logo, Spinner } from '@/components/ui'
import { mensajeError } from '@/lib/api'
import { rutaInicio, useAuth } from '@/lib/auth'
import { PanelMarca } from './Ingresar'

import { RUBROS } from '@/config'

export default function Registro() {
  const { registrar, usuario } = useAuth()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const [rol, setRol] = useState<'EMPRENDEDOR' | 'COMPRADOR'>(sp.get('rol') === 'COMPRADOR' ? 'COMPRADOR' : 'EMPRENDEDOR')
  const [f, setF] = useState({ nombre: '', apellido: '', email: '', telefono: '', password: '', password2: '', nombre_negocio: '', rubro: 'REGALOS', codigo_referido: (sp.get('ref') || '').toUpperCase() })
  const [acepto, setAcepto] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (usuario) nav(rutaInicio(usuario), { replace: true }) }, [usuario])

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    if (f.password !== f.password2) { setError('Las contraseñas no coinciden.'); return }
    if (!acepto) { setError('Debe aceptar el uso de sus datos para continuar.'); return }
    setCargando(true)
    try {
      const u = await registrar({ ...f, rol })
      toast.success(rol === 'EMPRENDEDOR' ? '¡Tu negocio ya está en EmprenD! Agrega tus primeros productos.' : '¡Cuenta creada! Ya puedes hacer pedidos.')
      nav(rol === 'EMPRENDEDOR' ? '/panel/productos' : rutaInicio(u))
    } catch (err) { setError(mensajeError(err)) } finally { setCargando(false) }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <PanelMarca />
      <div className="flex flex-col bg-white px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-ink-900"><ArrowLeft className="h-4 w-4" /> Volver al inicio</Link>
          <div className="lg:hidden"><Logo /></div>
        </div>
        <div className="mx-auto my-auto w-full max-w-lg py-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink-900">Crea tu cuenta</h1>
          <p className="mt-2 text-slate-500">¿Ya tienes cuenta? <Link to="/ingresar" className="font-semibold text-brand-600 hover:underline">Inicia sesión</Link></p>
          <div className="mt-7 grid grid-cols-2 gap-3">
            {([['EMPRENDEDOR', 'Soy emprendedor', 'Quiero gestionar mi negocio', Store], ['COMPRADOR', 'Soy comprador', 'Quiero comprar productos', ShoppingBag]] as const).map(([v, t, d, I]) => (
              <button key={v} type="button" onClick={() => setRol(v)} className={clsx('rounded-2xl p-4 text-left ring-2 transition', rol === v ? 'bg-brand-50 ring-brand-500' : 'ring-slate-200 hover:ring-slate-300')}>
                <I className={clsx('h-6 w-6', rol === v ? 'text-brand-600' : 'text-slate-400')} />
                <p className="mt-2 font-bold text-ink-900">{t}</p>
                <p className="text-xs text-slate-500">{d}</p>
              </button>
            ))}
          </div>
          <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={enviar}>
            <div><label className="label">Nombre *</label><input required className="input" value={f.nombre} onChange={set('nombre')} /></div>
            <div><label className="label">Apellidos</label><input className="input" value={f.apellido} onChange={set('apellido')} /></div>
            <div><label className="label">Correo electrónico *</label><input required type="email" className="input" value={f.email} onChange={set('email')} /></div>
            <div><label className="label">Celular</label><input className="input" value={f.telefono} onChange={set('telefono')} placeholder="7XXXXXXX" /></div>
            {rol === 'EMPRENDEDOR' && (
              <>
                <div><label className="label">Nombre del negocio *</label><input required className="input" value={f.nombre_negocio} onChange={set('nombre_negocio')} placeholder="Ej.: Tienda Mi Esperanza" /></div>
                <div><label className="label">Rubro</label>
                  <select className="input" value={f.rubro} onChange={set('rubro')}>{RUBROS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>
                <div className="sm:col-span-2"><label className="label">Código de invitación (opcional)</label>
                  <input id="codigo-referido" className="input uppercase" value={f.codigo_referido} onChange={set('codigo_referido')} placeholder="EMP-XXXXXX" />
                  <p className="mt-1 text-xs text-slate-500">Si otro emprendedor te invitó, escribe su código: los dos reciben un mes gratis.</p></div>
              </>
            )}
            <div><label className="label">Contraseña *</label><input required type="password" minLength={8} className="input" value={f.password} onChange={set('password')} placeholder="Mínimo 8 caracteres" /></div>
            <div><label className="label">Repetir contraseña *</label><input required type="password" className="input" value={f.password2} onChange={set('password2')} /></div>
            <label className="flex items-start gap-3 text-sm text-slate-600 sm:col-span-2">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-500" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
              Acepto que EmprenD guarde mis datos para prestar el servicio. Mis datos de ventas solo los veo yo.
            </label>
            {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 sm:col-span-2">{error}</p>}
            <button className="btn-primary py-3 text-base sm:col-span-2" disabled={cargando}>{cargando ? <Spinner className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />} Crear mi cuenta</button>
          </form>
        </div>
      </div>
    </div>
  )
}
