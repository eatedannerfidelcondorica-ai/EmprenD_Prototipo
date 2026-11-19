import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRight, BarChart3, Bell, Brain, Building2, CheckCircle2, FileSpreadsheet, LineChart, Lock, MessageCircle, Package,
  Phone, Send, ShieldCheck, ShoppingBag, Smartphone, Sparkles, Store, TrendingUp, Users, Zap,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ImagenProducto, Spinner } from '@/components/ui'
import { APP, CREADOR, enlaceWhatsApp } from '@/config'
import { api, mensajeError } from '@/lib/api'
import { Bs, n } from '@/lib/formato'

type Publico = { negocios: number; productos: number; ventas: number; modelo: null | { algoritmo: string; mejora_pct: number; wape: number } }
type ProdTienda = { id: number; nombre: string; precio_venta: string; emoji: string; foto: string | null; negocio_nombre: string }

const NOMBRE_ALGO: Record<string, string> = { RANDOM_FOREST: 'Random Forest', XGBOOST: 'XGBoost', PROMEDIO_MOVIL: 'Promedio móvil' }

function MockupPanel() {
  const puntos = [62, 70, 66, 80, 76, 92, 86, 104]
  const max = 120
  const xy = puntos.map((v, i) => `${20 + i * 44},${150 - (v / max) * 130}`).join(' ')
  return (
    <div className="relative">
      <div className="absolute -inset-6 rounded-[40px] bg-brand-400/20 blur-3xl" />
      <div className="relative rounded-3xl bg-white p-5 shadow-2xl ring-1 ring-white/20">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400">Osito Feliz · La Ceja</p>
            <p className="font-bold text-ink-900">Panel de indicadores</p>
          </div>
          <span className="badge bg-emerald-50 text-emerald-700">● En vivo</span>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[['Ventas hoy', 'Bs 342', '▲ 8 %'], ['Esta semana', 'Bs 2.115', '▲ 4 %'], ['Alertas', '4', 'reponer']].map(([a, b, c]) => (
            <div key={a} className="rounded-2xl bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">{a}</p>
              <p className="text-lg font-extrabold text-ink-900">{b}</p>
              <p className="text-[11px] font-semibold text-brand-600">{c}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-2xl bg-slate-50 p-3">
          <p className="mb-1 text-[11px] font-semibold text-slate-500">Ventas y pronóstico semanal</p>
          <svg viewBox="0 0 360 160" className="h-36 w-full">
            {[30, 70, 110, 150].map((y) => <line key={y} x1="10" x2="350" y1={y} y2={y} stroke="#e2e8f0" />)}
            <polygon points="328,40 350,22 350,72" fill="#F59E0B" opacity=".2" />
            <polyline points={xy} fill="none" stroke="#0B1F33" strokeWidth="3" strokeLinejoin="round" strokeDasharray="600" style={{ animation: 'draw 2.2s ease-out both' }} />
            <line x1="328" y1={150 - (104 / max) * 130} x2="350" y2="44" stroke="#F59E0B" strokeWidth="3" strokeDasharray="6 5" />
            <circle cx="350" cy="44" r="5" fill="#F59E0B" />
          </svg>
        </div>
      </div>
      <div className="absolute -bottom-8 -left-6 w-60 animate-float rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-100 sm:-left-10">
        <div className="flex items-center gap-2 text-xs font-bold text-violet-600"><Brain className="h-4 w-4" /> Predicción con ML</div>
        <p className="mt-1 text-sm font-semibold text-ink-900">Osito clásico 25 cm · próxima semana</p>
        <p className="text-2xl font-extrabold text-ink-900">21 <span className="text-sm font-semibold text-slate-500">unidades</span></p>
        <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">Sugerido comprar: 20</p>
      </div>
      <div className="absolute -right-4 -top-6 hidden animate-float rounded-2xl bg-ink-900 px-4 py-3 text-white shadow-xl [animation-delay:1.5s] sm:block">
        <p className="flex items-center gap-2 text-xs text-brand-300"><Bell className="h-3.5 w-3.5" /> Alerta de reposición</p>
        <p className="text-sm font-bold">Oso gigante 1,5 m · quedan 2</p>
      </div>
    </div>
  )
}

const FUNCIONES = [
  { i: ShoppingBag, t: 'Ventas en segundos', d: 'Registra una venta en pocos toques desde el celular. El stock se descuenta solo y cada venta queda guardada.' },
  { i: Package, t: 'Inventario siempre al día', d: 'Controla productos, ingresos de mercadería y stock mínimo. Sabrás qué tienes sin contar a mano.' },
  { i: Brain, t: 'Predicción con Machine Learning', d: 'Un modelo Random Forest aprende de tu historial y estima cuánto venderás la próxima semana.' },
  { i: Bell, t: 'Alertas inteligentes', d: 'Te avisa antes de quedarte sin un producto y te sugiere cuánto comprar, considerando la demanda prevista.' },
  { i: Store, t: 'Tienda en línea incluida', d: 'Tus productos aparecen en la tienda de EmprenD. Recibe pedidos con recojo o envío a domicilio.' },
  { i: BarChart3, t: 'Indicadores y reportes', d: 'Ventas del día, utilidad del mes, productos estrella y reportes en Excel listos para imprimir.' },
]

export default function Inicio() {
  const { data: pub } = useQuery({ queryKey: ['publico'], queryFn: async () => (await api.get<Publico>('/analitica/publico/')).data })
  const { data: prods } = useQuery({ queryKey: ['tienda-destacados'], queryFn: async () => (await api.get<{ results: ProdTienda[] }>('/tienda/productos/')).data.results.slice(0, 8) })
  const [f, setF] = useState({ nombre: '', correo: '', telefono: '', nombre_negocio: '', mensaje: '' })
  const contacto = useMutation({
    mutationFn: async () => (await api.post('/prospectos/', f)).data,
    onSuccess: (d) => { toast.success(d.detalle); setF({ nombre: '', correo: '', telefono: '', nombre_negocio: '', mensaje: '' }) },
    onError: (e) => toast.error(mensajeError(e)),
  })

  return (
    <>
      {/* ---------------------------------------------------------------- portada */}
      <section className="relative overflow-hidden bg-ink-950 pb-28 pt-32 text-white sm:pt-40">
        <div className="glow absolute inset-0" />
        <div className="rombos absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-5 lg:grid-cols-[1.05fr_1fr]">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-brand-200 ring-1 ring-white/15">
              <Sparkles className="h-3.5 w-3.5" /> Sistema web con Machine Learning · Hecho en El Alto
            </span>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
              Tu emprendimiento sabe <span className="bg-gradient-to-r from-brand-300 to-sun-400 bg-clip-text text-transparent">cuánto venderá</span> la próxima semana.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-300">
              EmprenD registra tus ventas e inventario, analiza tu historial y predice la demanda de cada producto para que compres lo justo: sin faltantes y sin mercadería parada.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/registro" className="btn-sun px-6 py-3.5 text-base">Crear mi cuenta gratis <ArrowRight className="h-5 w-5" /></Link>
              <Link to="/ingresar" className="btn bg-white/10 px-6 py-3.5 text-base text-white ring-1 ring-white/20 hover:bg-white/15">Iniciar sesión</Link>
            </div>
            <div className="mt-12 grid max-w-lg grid-cols-3 gap-6">
              {[[pub?.negocios, 'emprendimientos'], [pub?.productos, 'productos en la tienda'], [pub?.ventas, 'ventas analizadas']].map(([v, t]) => (
                <div key={String(t)}>
                  <p className="text-3xl font-extrabold text-white">{v === undefined ? '—' : n(v as number)}</p>
                  <p className="text-xs text-slate-400">{t}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="animate-fade-up px-4 [animation-delay:.15s] sm:px-10 lg:px-0"><MockupPanel /></div>
        </div>
        <div className="aguayo absolute inset-x-0 bottom-0 h-2.5" />
      </section>

      {/* ---------------------------------------------------------------- confianza */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-12 gap-y-4 px-5 py-7 text-sm font-semibold text-slate-500">
          <span className="flex items-center gap-2"><Smartphone className="h-5 w-5 text-brand-500" /> Funciona en tu celular</span>
          <span className="flex items-center gap-2"><Lock className="h-5 w-5 text-brand-500" /> Datos protegidos (ISO/IEC 27002)</span>
          <span className="flex items-center gap-2"><Zap className="h-5 w-5 text-brand-500" /> Registro de venta en segundos</span>
          <span className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-brand-500" /> Calidad evaluada con ISO/IEC 25010</span>
        </div>
      </section>

      {/* ---------------------------------------------------------------- funciones */}
      <section id="funciones" className="scroll-mt-20 bg-slate-50 py-24">
        <div className="mx-auto max-w-7xl px-5">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-[.18em] text-brand-600">Todo en un solo lugar</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Deja el cuaderno. Toma mejores decisiones.</h2>
            <p className="mt-4 text-slate-500">Diseñado para puestos de ropa, peluches, celulares, laptops, repuestos y artefactos de La Ceja y de toda Bolivia, pensado para quien atiende clientes mientras usa el sistema.</p>
          </div>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FUNCIONES.map((x, k) => (
              <div key={x.t} className="group card relative overflow-hidden p-7 transition hover:-translate-y-1 hover:shadow-xl">
                <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand-50 transition group-hover:scale-125" />
                <div className={`relative grid h-12 w-12 place-items-center rounded-2xl ${k === 2 ? 'bg-violet-100 text-violet-600' : 'bg-brand-100 text-brand-700'}`}><x.i className="h-6 w-6" /></div>
                <h3 className="relative mt-5 text-lg font-bold text-ink-900">{x.t}</h3>
                <p className="relative mt-2 text-sm leading-relaxed text-slate-500">{x.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- machine learning */}
      <section id="inteligencia" className="relative scroll-mt-20 overflow-hidden bg-ink-900 py-24 text-white">
        <div className="rombos absolute inset-0 opacity-40" />
        <div className="relative mx-auto grid max-w-7xl gap-14 px-5 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-sm font-bold uppercase tracking-[.18em] text-brand-300">Inteligencia artificial aplicada</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Machine Learning que entiende tu negocio</h2>
            <p className="mt-4 text-slate-300">
              EmprenD compara varios modelos con tus datos reales y solo publica el que demuestra ser más preciso. Considera la semana del año, las fiestas y feriados, los días de cobro de sueldos y la tendencia de cada producto.
            </p>
            <div className="mt-8 space-y-4">
              {[
                ['1', 'Registra', 'Cada venta alimenta el historial de tu negocio.'],
                ['2', 'Aprende', 'Random Forest y XGBoost se entrenan con validación temporal.'],
                ['3', 'Predice', 'Estima la demanda semanal de cada producto con su rango.'],
                ['4', 'Sugiere', 'Calcula cuánto comprar y te avisa con una alerta.'],
              ].map(([k, t, d]) => (
                <div key={k} className="flex gap-4 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-500 font-extrabold">{k}</span>
                  <div><p className="font-bold">{t}</p><p className="text-sm text-slate-400">{d}</p></div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-3xl bg-white p-7 text-ink-900 shadow-2xl">
            <div className="flex items-center justify-between">
              <p className="font-bold">Modelo publicado actualmente</p>
              <span className="badge bg-violet-100 text-violet-700"><Brain className="h-3.5 w-3.5" /> ML</span>
            </div>
            <p className="mt-4 text-4xl font-extrabold">{pub?.modelo ? NOMBRE_ALGO[pub.modelo.algoritmo] ?? pub.modelo.algoritmo : 'Random Forest'}</p>
            <p className="mt-1 text-sm text-slate-500">seleccionado automáticamente frente al promedio móvil de 4 semanas</p>
            <div className="mt-6 grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-emerald-50 p-4">
                <p className="text-xs font-semibold text-emerald-700">Más preciso que la referencia</p>
                <p className="text-3xl font-extrabold text-emerald-700">{pub?.modelo ? `${pub.modelo.mejora_pct} %` : '—'}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">Error porcentual (WAPE)</p>
                <p className="text-3xl font-extrabold">{pub?.modelo ? `${pub.modelo.wape} %` : '—'}</p>
              </div>
            </div>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-600">
              {['Validación temporal: se evalúa con semanas que el modelo nunca vio', 'Rango de confianza del 80 % en cada predicción', 'Inventario de seguridad según el error de cada producto', 'Reentrenamiento mensual automático'].map((t) => (
                <li key={t} className="flex gap-2"><CheckCircle2 className="h-5 w-5 shrink-0 text-brand-500" /> {t}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- roles */}
      <section id="roles" className="scroll-mt-20 bg-white py-24">
        <div className="mx-auto max-w-7xl px-5">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-[.18em] text-brand-600">Una plataforma, tres perfiles</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">¿Cómo usarás EmprenD?</h2>
          </div>
          <div className="mt-14 grid gap-6 lg:grid-cols-3">
            {[
              { i: TrendingUp, t: 'Emprendedor', c: 'from-brand-500 to-teal-700', d: 'Para dueños de tiendas y negocios que quieren ordenar sus ventas y anticipar la demanda.',
                l: ['Punto de venta y control de inventario', 'Predicción de demanda y alertas', 'Pedidos en línea, finanzas y reportes'], a: 'Registrar mi negocio', to: '/registro?rol=EMPRENDEDOR' },
              { i: ShoppingBag, t: 'Comprador', c: 'from-sun-500 to-orange-600', d: 'Para vecinos y clientes que quieren comprar a los emprendimientos de su zona.',
                l: ['Catálogo de varios negocios', 'Carrito, recojo o envío a domicilio', 'Seguimiento de pedidos y reseñas'], a: 'Crear cuenta de comprador', to: '/registro?rol=COMPRADOR' },
              { i: Building2, t: 'Administrador', c: 'from-ink-700 to-ink-950', d: 'Para la asociación o institución que acompaña a los emprendimientos.',
                l: ['Indicadores de toda la plataforma', 'Gestión de usuarios y negocios', 'Entrenamiento de modelos de ML'], a: 'Ver la tienda', to: '/tienda' },
            ].map((r) => (
              <div key={r.t} className="card flex flex-col overflow-hidden">
                <div className={`bg-gradient-to-br ${r.c} p-7 text-white`}>
                  <r.i className="h-8 w-8" />
                  <h3 className="mt-4 text-2xl font-extrabold">{r.t}</h3>
                  <p className="mt-2 text-sm text-white/85">{r.d}</p>
                </div>
                <div className="flex flex-1 flex-col p-7">
                  <ul className="flex-1 space-y-3 text-sm text-slate-600">
                    {r.l.map((x) => <li key={x} className="flex gap-2"><CheckCircle2 className="h-5 w-5 shrink-0 text-brand-500" /> {x}</li>)}
                  </ul>
                  <Link to={r.to} className="btn-ghost mt-6">{r.a} <ArrowRight className="h-4 w-4" /></Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- tienda */}
      {!!prods?.length && (
        <section className="bg-slate-50 py-24">
          <div className="mx-auto max-w-7xl px-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-bold uppercase tracking-[.18em] text-brand-600">Tienda EmprenD</p>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-900">Compra a los emprendedores de tu zona</h2>
              </div>
              <Link to="/tienda" className="btn-dark">Ver toda la tienda <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
              {prods.map((p) => (
                <Link to="/tienda" key={p.id} className="card group overflow-hidden transition hover:-translate-y-1 hover:shadow-lg">
                  <ImagenProducto foto={p.foto} emoji={p.emoji} id={p.id} className="h-36 w-full text-6xl" redondo="rounded-none" />
                  <div className="p-4">
                    <p className="truncate font-bold text-ink-900">{p.nombre}</p>
                    <p className="truncate text-xs text-slate-500">{p.negocio_nombre}</p>
                    <p className="mt-2 font-extrabold text-brand-700">{Bs(p.precio_venta)}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- creador y contacto */}
      <section id="contacto" className="scroll-mt-20 bg-white py-24">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-2">
          <div className="relative overflow-hidden rounded-3xl bg-ink-900 p-9 text-white">
            <div className="aguayo-v absolute inset-y-0 right-0 w-3" />
            <p className="text-sm font-bold uppercase tracking-[.18em] text-brand-300">Creador de EmprenD</p>
            <div className="mt-6 flex items-center gap-5">
              <div className="grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-brand-400 to-teal-700 text-3xl font-extrabold">DC</div>
              <div>
                <p className="text-2xl font-extrabold">{CREADOR.nombre}</p>
                <p className="text-slate-300">{CREADOR.cargo}</p>
              </div>
            </div>
            <p className="mt-6 leading-relaxed text-slate-300">
              Estudiante de {CREADOR.carrera}. EmprenD nace como proyecto integrador para ayudar a los microemprendimientos de El Alto a dejar el cuaderno y tomar decisiones con datos.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <a href={enlaceWhatsApp()} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 hover:bg-white/15">
                <MessageCircle className="h-6 w-6 text-emerald-400" />
                <div><p className="text-xs text-slate-400">WhatsApp</p><p className="font-bold">{CREADOR.telefono}</p></div>
              </a>
              <a href={`tel:${CREADOR.telefono.replace(/\D/g, '')}`} className="flex items-center gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 hover:bg-white/15">
                <Phone className="h-6 w-6 text-sun-400" />
                <div><p className="text-xs text-slate-400">Teléfono</p><p className="font-bold">{CREADOR.telefono}</p></div>
              </a>
            </div>
            <a href={APP.documento} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand-300 hover:text-brand-200">
              <FileSpreadsheet className="h-4 w-4" /> Ver el documento del proyecto (PDF)
            </a>
          </div>
          <form className="card p-8" onSubmit={(e) => { e.preventDefault(); contacto.mutate() }}>
            <h2 className="text-2xl font-extrabold text-ink-900">¿Quieres EmprenD en tu negocio?</h2>
            <p className="mt-1 text-sm text-slate-500">Déjanos tus datos y te ayudamos a empezar.</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div><label className="label">Nombre completo *</label><input required className="input" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></div>
              <div><label className="label">Correo electrónico *</label><input required type="email" className="input" value={f.correo} onChange={(e) => setF({ ...f, correo: e.target.value })} /></div>
              <div><label className="label">Teléfono</label><input className="input" value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} /></div>
              <div><label className="label">Nombre del negocio</label><input className="input" value={f.nombre_negocio} onChange={(e) => setF({ ...f, nombre_negocio: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="label">Mensaje</label><textarea rows={4} className="input" value={f.mensaje} onChange={(e) => setF({ ...f, mensaje: e.target.value })} placeholder="Cuéntanos sobre tu emprendimiento" /></div>
            </div>
            <button className="btn-primary mt-6 w-full py-3" disabled={contacto.isPending}>
              {contacto.isPending ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" />} Enviar mensaje
            </button>
          </form>
        </div>
      </section>

      <section className="bg-gradient-to-r from-brand-600 to-teal-800 py-16 text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-5 text-center md:flex-row md:text-left">
          <div>
            <h2 className="text-3xl font-extrabold">Empieza hoy. Es gratis.</h2>
            <p className="mt-2 text-brand-50">Crea tu cuenta en menos de un minuto y registra tu primera venta.</p>
          </div>
          <div className="flex gap-3">
            <Link to="/registro" className="btn-sun px-6 py-3.5 text-base">Crear mi cuenta <ArrowRight className="h-5 w-5" /></Link>
            <Link to="/tienda" className="btn bg-white/15 px-6 py-3.5 text-base text-white hover:bg-white/25"><Users className="h-5 w-5" /> Explorar tienda</Link>
          </div>
        </div>
      </section>
    </>
  )
}

export { LineChart }
