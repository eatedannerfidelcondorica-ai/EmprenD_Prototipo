import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowRight, Brain, ClipboardList, Coins, PiggyBank, Receipt, ShoppingCart, Sparkles, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Barras, Dona, LineaArea } from '@/components/graficos'
import { Cargando, Encabezado, ImagenProducto, Spinner, Stat } from '@/components/ui'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { Bs, n, semana } from '@/lib/formato'

type Panel = {
  negocio: { nombre: string; rubro: string }
  kpis: Record<string, number | null>
  serie_30: { fecha: string; total: number; ventas: number }[]
  semanas: { semana: string; total: number; parcial: boolean }[]
  pronostico: { semana: string; total: number } | null
  top_productos: { id: number; nombre: string; emoji: string; foto: string | null; unidades: number; total: number }[]
  categorias: { nombre: string; total: number }[]
  dia_semana: { dia: string; promedio: number }[]
}
type Alerta = { id: number; tipo: string; mensaje: string; cantidad_sugerida: number; producto: number | null; producto_nombre: string; producto_emoji: string; producto_foto: string | null }

export default function Resumen() {
  const { usuario } = useAuth()
  const { data, isLoading } = useQuery({ queryKey: ['panel'], queryFn: async () => (await api.get<Panel>('/analitica/panel/')).data })
  const { data: alertas } = useQuery({ queryKey: ['alertas', 'PENDIENTE'], queryFn: async () => (await api.get<Alerta[]>('/alertas/')).data })
  const { data: asis, isLoading: cargAsis } = useQuery({ queryKey: ['asistente'], queryFn: async () => (await api.get<{ fuente: string; recomendaciones: string[] }>('/predicciones/asistente/')).data })

  if (isLoading || !data) return <Cargando texto="Preparando tu panel..." />
  const k = data.kpis
  const hora = new Date().getHours()
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  const semanas = [...data.semanas.map((s) => ({ ...s, pron: false })), ...(data.pronostico ? [{ semana: data.pronostico.semana, total: data.pronostico.total, parcial: false, pron: true }] : [])]

  return (
    <>
      <Encabezado titulo={`${saludo}, ${usuario?.nombre} 👋`} subtitulo={`Así va ${data.negocio.nombre} hoy`}
        acciones={<><Link to="/panel/prediccion" className="btn-ghost"><Brain className="h-4 w-4" /> Predicción</Link><Link to="/panel/vender" className="btn-primary"><ShoppingCart className="h-4 w-4" /> Nueva venta</Link></>} />

      {!k.productos && (
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-r from-brand-600 to-teal-800 p-7 text-white">
          <div className="rombos absolute inset-0 opacity-30" />
          <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xl font-extrabold">¡Bienvenido a EmprenD! Empecemos en 3 pasos</p>
              <p className="mt-1 text-sm text-brand-50">1. Registra tus productos · 2. Registra tus ventas cada día · 3. Desde la octava semana el modelo de Machine Learning predecirá tu demanda.</p>
            </div>
            <Link to="/panel/productos" className="btn-sun shrink-0">Agregar mi primer producto <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat titulo="Ventas de hoy" valor={Bs(k.ventas_hoy)} tendencia={k.var_hoy} detalle={`${k.n_ventas_hoy} ventas`} icono={<Receipt className="h-5 w-5" />} />
        <Stat titulo="Últimos 7 días" valor={Bs(k.ventas_7)} tendencia={k.var_7} detalle="vs. 7 días anteriores" icono={<TrendingUp className="h-5 w-5" />} tono="ink" />
        <Stat titulo="Utilidad del mes" valor={Bs(k.utilidad_mes)} detalle={`ventas ${Bs(k.ventas_mes)}`} icono={<PiggyBank className="h-5 w-5" />} tono="violet" />
        <Stat titulo="Pronóstico próxima semana" valor={data.pronostico ? Bs(data.pronostico.total) : '—'} detalle={data.pronostico ? semana(data.pronostico.semana) : 'sin modelo'} icono={<Brain className="h-5 w-5" />} tono="sun" />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link to="/panel/alertas" className="card flex items-center gap-4 p-4 transition hover:shadow-md"><div className="grid h-11 w-11 place-items-center rounded-xl bg-rose-50 text-rose-600"><AlertTriangle className="h-5 w-5" /></div><div><p className="text-xl font-extrabold">{k.alertas}</p><p className="text-xs text-slate-500">alertas por atender</p></div></Link>
        <Link to="/panel/pedidos" className="card flex items-center gap-4 p-4 transition hover:shadow-md"><div className="grid h-11 w-11 place-items-center rounded-xl bg-sky-50 text-sky-600"><ClipboardList className="h-5 w-5" /></div><div><p className="text-xl font-extrabold">{k.pedidos_pendientes}</p><p className="text-xs text-slate-500">pedidos en curso</p></div></Link>
        <div className="card flex items-center gap-4 p-4"><div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600"><Coins className="h-5 w-5" /></div><div><p className="text-xl font-extrabold">{Bs(k.ticket_promedio)}</p><p className="text-xs text-slate-500">ticket promedio del mes</p></div></div>
        <div className="card flex items-center gap-4 p-4"><div className="grid h-11 w-11 place-items-center rounded-xl bg-amber-50 text-amber-600"><Coins className="h-5 w-5" /></div><div><p className="text-xl font-extrabold">{Bs(k.valor_inventario)}</p><p className="text-xs text-slate-500">valor del inventario</p></div></div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between"><h3 className="font-bold text-ink-900">Ventas de los últimos 30 días</h3><span className="text-xs text-slate-500">Bs por día</span></div>
          <LineaArea etiquetas={data.serie_30.map((d) => new Date(`${d.fecha}T12:00`).toLocaleDateString('es-BO', { day: '2-digit', month: 'short' }))} valores={data.serie_30.map((d) => d.total)} alto={340} />
        </div>
        <div className="relative overflow-hidden rounded-2xl bg-ink-900 p-6 text-white">
          <div className="rombos absolute inset-0 opacity-30" />
          <div className="relative">
            <p className="flex items-center gap-2 text-sm font-bold text-brand-300"><Sparkles className="h-4 w-4" /> Asistente EmprenD</p>
            <p className="mt-1 text-xs text-slate-400">{asis?.fuente === 'gemini' ? 'Redactado con Gemini a partir de tus datos' : 'Generado con tus datos y el modelo de ML'}</p>
            <div className="mt-4 space-y-3">
              {cargAsis && <Spinner className="h-5 w-5 text-brand-300" />}
              {asis?.recomendaciones.slice(0, 4).map((r, i) => (
                <p key={i} className="rounded-xl bg-white/5 p-3 text-sm leading-relaxed text-slate-200 ring-1 ring-white/10">{r}</p>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-bold text-ink-900">Ventas por semana y pronóstico</h3>
            <span className="flex items-center gap-3 text-xs text-slate-500"><span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-ink-900" />Real</span><span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-sun-500" />Pronóstico ML</span></span>
          </div>
          <Barras etiquetas={semanas.map((s) => new Date(`${s.semana}T12:00`).toLocaleDateString('es-BO', { day: '2-digit', month: 'short' }) + (s.parcial ? '*' : ''))}
            valores={semanas.map((s) => s.total)} resaltar={data.pronostico ? semanas.length - 1 : -1} />
          <p className="mt-2 text-xs text-slate-400">* semana en curso. La última barra es la demanda estimada por el modelo, valorizada a precio de venta.</p>
        </div>
        <div className="card p-6">
          <h3 className="mb-4 font-bold text-ink-900">Ventas por categoría (30 días)</h3>
          <Dona etiquetas={data.categorias.map((c) => c.nombre)} valores={data.categorias.map((c) => c.total)} />
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card p-6">
          <h3 className="mb-4 font-bold text-ink-900">Productos estrella del mes</h3>
          <ul className="space-y-3">
            {data.top_productos.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3">
                <span className="w-5 text-sm font-bold text-slate-400">{i + 1}</span>
                <ImagenProducto foto={p.foto} emoji={p.emoji} id={p.id} className="h-10 w-10 text-xl" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{p.nombre}</p><p className="text-xs text-slate-500">{n(p.unidades)} unidades</p></div>
                <span className="text-sm font-bold">{Bs(p.total)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-6">
          <h3 className="mb-4 font-bold text-ink-900">Venta promedio por día de la semana</h3>
          <Barras etiquetas={data.dia_semana.map((d) => d.dia)} valores={data.dia_semana.map((d) => d.promedio)} color="#14B8A6" alto={240} />
        </div>
        <div className="card p-6">
          <div className="mb-4 flex items-center justify-between"><h3 className="font-bold text-ink-900">Alertas de reposición</h3><Link to="/panel/alertas" className="text-xs font-semibold text-brand-600">Ver todas</Link></div>
          <ul className="space-y-2.5">
            {!alertas?.length && <p className="text-sm text-slate-500">Sin alertas pendientes. ¡Todo en orden!</p>}
            {alertas?.filter((a) => a.tipo !== 'PEDIDO').slice(0, 5).map((a) => (
              <li key={a.id} className={`flex items-center gap-3 rounded-xl p-3 text-sm ${a.tipo === 'STOCK_MINIMO' ? 'bg-rose-50' : 'bg-amber-50'}`}>
                <ImagenProducto foto={a.producto_foto} emoji={a.producto_emoji} id={a.producto ?? a.id} className="h-10 w-10 text-xl" />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{a.producto_nombre}</p><p className="text-xs text-slate-600">Comprar {a.cantidad_sugerida}</p></div>
                <Link to="/panel/alertas" className="text-slate-400 hover:text-ink-900"><ArrowRight className="h-4 w-4" /></Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  )
}
