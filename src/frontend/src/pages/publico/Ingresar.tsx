import { ArrowLeft, Eye, EyeOff, LogIn, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Logo, Spinner } from '@/components/ui'
import { mensajeError } from '@/lib/api'
import { rutaInicio, useAuth } from '@/lib/auth'

const DEMO = [
  { r: 'Emprendedor', e: 'rosa@emprend.bo', p: 'Demo2026!', d: 'Osito Feliz · Peluches' },
  { r: 'Comprador', e: 'maria@correo.bo', p: 'Demo2026!', d: 'María Flores' },
  { r: 'Administrador', e: 'admin@emprend.bo', p: 'Admin2026!', d: 'Plataforma' },
]

export function PanelMarca() {
  return (
    <div className="relative hidden overflow-hidden bg-ink-950 p-12 text-white lg:flex lg:flex-col">
      <div className="glow absolute inset-0" />
      <div className="rombos absolute inset-0 opacity-50" />
      <div className="relative"><Logo claro /></div>
      <div className="relative my-auto">
        <h2 className="text-4xl font-extrabold leading-tight">Vende, controla y anticipa la demanda de tu negocio.</h2>
        <p className="mt-4 max-w-md text-slate-300">Inventario, ventas, pedidos en línea y predicciones con Machine Learning en un solo lugar.</p>
        <div className="mt-10 grid max-w-md grid-cols-2 gap-4">
          {[['🧠', 'Predicción semanal'], ['🔔', 'Alertas de reposición'], ['🛒', 'Tienda en línea'], ['📊', 'Reportes en Excel']].map(([e, t]) => (
            <div key={t} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10"><span className="text-2xl">{e}</span><p className="mt-2 text-sm font-semibold">{t}</p></div>
          ))}
        </div>
      </div>
      <div className="aguayo absolute inset-x-0 bottom-0 h-2" />
    </div>
  )
}

export default function Ingresar() {
  const { ingresar, usuario } = useAuth()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [ver, setVer] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [pideCodigo, setPideCodigo] = useState(false)
  const [codigo, setCodigo] = useState('')

  useEffect(() => { if (usuario) nav(sp.get('siguiente') || rutaInicio(usuario), { replace: true }) }, [usuario])

  const enviar = async (e?: React.FormEvent, em = email, pw = password) => {
    e?.preventDefault()
    setError(''); setCargando(true)
    try {
      const u = await ingresar(em, pw, pideCodigo ? codigo : undefined)
      if (!u) { setPideCodigo(true); return }
      toast.success(`¡Bienvenido, ${u.nombre}!`)
    } catch (err) {
      setError(mensajeError(err, 'Correo o contraseña incorrectos.'))
    } finally { setCargando(false) }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <PanelMarca />
      <div className="flex flex-col bg-white px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-ink-900"><ArrowLeft className="h-4 w-4" /> Volver al inicio</Link>
          <div className="lg:hidden"><Logo /></div>
        </div>
        <div className="mx-auto my-auto w-full max-w-md py-10">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink-900">Iniciar sesión</h1>
          <p className="mt-2 text-slate-500">¿No tienes cuenta? <Link to="/registro" className="font-semibold text-brand-600 hover:underline">Regístrate gratis</Link></p>
          <form className="mt-8 space-y-4" onSubmit={enviar}>
            <div>
              <label className="label">Correo electrónico</label>
              <input id="email" name="email" className="input py-3" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@ejemplo.com" />
            </div>
            <div>
              <label className="label">Contraseña</label>
              <div className="relative">
                <input id="password" name="password" className="input py-3 pr-11" type={ver ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                <button type="button" onClick={() => setVer(!ver)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Mostrar contraseña">{ver ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
              </div>
            </div>
            {pideCodigo && (
              <div className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-200">
                <label className="label flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand-600" /> Código de verificación</label>
                <input id="codigo-2fa" name="codigo" className="input py-3 text-center text-2xl font-bold tracking-[.5em]" inputMode="numeric" autoComplete="one-time-code"
                  maxLength={6} autoFocus required value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} placeholder="000000" />
                <p className="mt-2 text-xs text-slate-500">Abre tu aplicación de autenticación (Google Authenticator, Microsoft Authenticator u otra) y escribe el código de 6 dígitos.</p>
              </div>
            )}
            {error && <p id="msg-error" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p>}
            <button id="btn-ingresar" type="submit" className="btn-primary w-full py-3 text-base" disabled={cargando}>{cargando ? <Spinner className="h-5 w-5" /> : <LogIn className="h-5 w-5" />} Ingresar</button>
            <p className="text-center text-xs text-slate-400">Conexión protegida · Tras 5 intentos fallidos el acceso se bloquea 15 minutos</p>
          </form>
          <div className="mt-10 rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-200">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Cuentas de demostración</p>
            <div className="mt-3 grid gap-2">
              {DEMO.map((d) => (
                <button key={d.e} type="button" disabled={cargando} onClick={() => { setEmail(d.e); setPassword(d.p); enviar(undefined, d.e, d.p) }}
                  className="flex items-center justify-between rounded-xl bg-white px-4 py-2.5 text-left text-sm ring-1 ring-slate-200 transition hover:ring-brand-400">
                  <span><b className="text-ink-900">{d.r}</b> <span className="text-slate-500">· {d.d}</span></span>
                  <span className="text-xs text-slate-400">{d.e}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
