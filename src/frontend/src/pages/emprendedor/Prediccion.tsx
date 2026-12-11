import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Brain, CalendarRange, Info, Lightbulb, PackagePlus, RefreshCw, ShieldCheck, Target, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Pronostico } from '@/components/graficos'
import { Cargando, Encabezado, ImagenProducto, Modal, Spinner, Vacio } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { fecha, n, semana, plural } from '@/lib/formato'

type Fila = {
  producto_id: number; nombre: string; emoji: string; foto: string | null; unidad: string; categoria: string; stock_actual: number; promedio_semanal: number
  semana_inicio: string | null; cantidad: number | null; limite_inferior: number | null; limite_superior: number | null; seguridad: number | null; sugerida: number | null
  explicacion?: string; metodo?: string | null
}
type Modelo = { algoritmo: string; version: number; fecha_entrenamiento: string; mae: number; rmse: number; mape: number; wape: number; wape_referencia: number; mejora_pct: number; n_productos: number; semanas_prueba: number }
type Detalle = {
  producto: { id: number; nombre: string; emoji: string; unidad: string; stock_actual: number; stock_minimo: number; unidad_compra: number }
  historial: { semana: string; cantidad: number }[]
  prediccion: { semana_inicio: string; cantidad: number; limite_inferior: number; limite_superior: number; seguridad: number; sugerida: number; explicacion?: string; metodo?: string } | null
  minimo_semanas: number
}
export const NOMBRE_ALGO: Record<string, string> = { RANDOM_FOREST: 'Random Forest', XGBOOST: 'XGBoost', PROMEDIO_MOVIL: 'Promedio móvil (4 semanas)' }

function DetalleProducto({ id, onCerrar }: { id: number; onCerrar: () => void }) {
  const { data, isLoading } = useQuery({ queryKey: ['pred-prod', id], queryFn: async () => (await api.get<Detalle>(`/predicciones/producto/${id}/`)).data })
  const h = data?.historial ?? []
  const p = data?.prediccion
  const etiquetas = [...h.map((x) => x.semana), ...(p ? [p.semana_inicio] : [])].map((s) => new Date(`${s}T12:00`).toLocaleDateString('es-BO', { day: '2-digit', month: 'short' }))
  const k = h.length
  return (
    <Modal abierto onCerrar={onCerrar} titulo={data ? data.producto.nombre : 'Cargando...'} ancho="max-w-4xl">
      {isLoading || !data ? <Cargando /> : (
        <>
          {!p ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Este producto aún no tiene suficiente historial ni productos parecidos para estimarlo. La predicción estará disponible cuando tenga al menos {data.minimo_semanas} semanas de ventas.</p> : (
            <div className="mb-5 grid gap-3 sm:grid-cols-4">
              <div className="rounded-2xl bg-violet-50 p-4"><p className="text-xs font-semibold text-violet-700">Demanda estimada</p><p className="text-2xl font-extrabold text-violet-900">{n(p.cantidad)} <span className="text-sm">{plural(p.cantidad, data.producto.unidad)}</span></p><p className="text-xs text-violet-700">{semana(p.semana_inicio)}</p></div>
              <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-500">Rango probable (80 %)</p><p className="text-2xl font-extrabold">{n(p.limite_inferior)} – {n(p.limite_superior)}</p></div>
              <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-500">Stock actual / seguridad</p><p className="text-2xl font-extrabold">{data.producto.stock_actual} <span className="text-sm text-slate-400">/ {p.seguridad}</span></p></div>
              <div className="rounded-2xl bg-amber-50 p-4"><p className="text-xs font-semibold text-amber-700">Compra sugerida</p><p className="text-2xl font-extrabold text-amber-900">{p.sugerida}</p><p className="text-xs text-amber-700">paquetes de {data.producto.unidad_compra}</p></div>
              {p.explicacion && <p className="flex items-start gap-2 rounded-2xl bg-violet-50 p-4 text-sm text-violet-900 sm:col-span-4"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0" /> <span><b>¿Por qué?</b> {p.explicacion}</span></p>}
            </div>
          )}
          <Pronostico etiquetas={etiquetas} unidad={data.producto.unidad}
            reales={[...h.map((x) => x.cantidad), ...(p ? [null] : [])]}
            prediccion={[...h.map((_, i) => (i === k - 1 ? h[k - 1].cantidad : null)), ...(p ? [p.cantidad] : [])]}
            inferior={[...h.map((_, i) => (i === k - 1 ? h[k - 1].cantidad : null)), ...(p ? [p.limite_inferior] : [])]}
            superior={[...h.map((_, i) => (i === k - 1 ? h[k - 1].cantidad : null)), ...(p ? [p.limite_superior] : [])]} />
          <p className="mt-3 text-xs text-slate-500">Ventas semanales de las últimas {h.length} semanas completas y pronóstico de la próxima semana con su rango de confianza.</p>
          {p && p.sugerida > 0 && <div className="mt-5 flex justify-end"><Link to={`/panel/inventario?producto=${data.producto.id}&cantidad=${p.sugerida}`} className="btn-primary"><PackagePlus className="h-4 w-4" /> Registrar compra sugerida</Link></div>}
        </>
      )}
    </Modal>
  )
}

export default function Prediccion() {
  const qc = useQueryClient()
  const [sel, setSel] = useState<number | null>(null)
  const [info, setInfo] = useState(false)
  const { data, isLoading } = useQuery({ queryKey: ['predicciones'], queryFn: async () => (await api.get<{ modelo: Modelo | null; productos: Fila[] }>('/predicciones/')).data })
  const actualizar = useMutation({
    mutationFn: async () => (await api.post('/predicciones/actualizar/')).data,
    onSuccess: (d) => { toast.success(d.detalle); ['predicciones', 'alertas', 'panel', 'productos', 'contadores'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  if (isLoading || !data) return <Cargando texto="Consultando el modelo de Machine Learning..." />
  const m = data.modelo
  const conPred = data.productos.filter((p) => p.cantidad !== null)
  const comprar = conPred.filter((p) => (p.sugerida ?? 0) > 0)

  return (
    <>
      <Encabezado titulo="Predicción de la demanda" subtitulo={conPred[0]?.semana_inicio ? `Pronóstico para la semana del ${semana(conPred[0].semana_inicio)}` : 'Machine Learning aplicado a tus ventas'}
        acciones={<><button className="btn-ghost" onClick={() => setInfo(true)}><Info className="h-4 w-4" /> ¿Cómo funciona?</button>
          <button className="btn-dark" disabled={actualizar.isPending} onClick={() => actualizar.mutate()}>{actualizar.isPending ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />} Actualizar predicciones</button></>} />

      {m ? (
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-ink-900 p-6 text-white">
          <div className="rombos absolute inset-0 opacity-30" />
          <div className="relative grid gap-6 lg:grid-cols-[1.2fr_2fr] lg:items-center">
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-brand-300"><Brain className="h-4 w-4" /> Modelo activo · versión {m.version}</p>
              <p className="mt-1 text-3xl font-extrabold">{NOMBRE_ALGO[m.algoritmo] ?? m.algoritmo}</p>
              <p className="mt-1 text-sm text-slate-400">Entrenado el {fecha(m.fecha_entrenamiento, true)} con {m.n_productos} productos</p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[['Error medio (MAE)', `±${n(m.mae)} u.`, Target], ['Error porcentual (WAPE)', `${n(m.wape)} %`, TrendingUp], ['Mejora vs. referencia', `${m.mejora_pct > 0 ? '+' : ''}${n(m.mejora_pct)} %`, ShieldCheck], ['Semanas de prueba', `${m.semanas_prueba}`, CalendarRange]].map(([t, v, I]) => {
                const Icono = I as typeof Target
                return <div key={t as string} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10"><Icono className="h-4 w-4 text-brand-300" /><p className="mt-2 text-xl font-extrabold">{v as string}</p><p className="text-[11px] text-slate-400">{t as string}</p></div>
              })}
            </div>
          </div>
        </div>
      ) : <div className="card mb-6"><Vacio icono="🧠" titulo="Aún no hay un modelo entrenado" texto="El administrador debe entrenar el modelo desde el panel de administración." /></div>}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><p className="text-sm text-slate-500">Productos con predicción</p><p className="text-3xl font-extrabold">{conPred.length}<span className="text-base text-slate-400"> / {data.productos.length}</span></p></div>
        <div className="card p-5"><p className="text-sm text-slate-500">Productos que conviene reponer</p><p className="text-3xl font-extrabold text-amber-600">{comprar.length}</p></div>
        <div className="card p-5"><p className="text-sm text-slate-500">Unidades estimadas próxima semana</p><p className="text-3xl font-extrabold">{n(conPred.reduce((s, p) => s + (p.cantidad ?? 0), 0))}</p></div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead><tr><th>Producto</th><th className="text-center">Promedio semanal (8 sem.)</th><th className="text-center">Demanda estimada</th><th className="text-center">Rango</th><th className="text-center">Stock</th><th className="text-center">Compra sugerida</th><th></th></tr></thead>
            <tbody>
              {data.productos.map((p) => {
                const sube = p.cantidad !== null && p.cantidad > p.promedio_semanal * 1.1
                return (
                  <tr key={p.producto_id} className="cursor-pointer" onClick={() => setSel(p.producto_id)}>
                    <td><div className="flex items-center gap-3"><ImagenProducto foto={p.foto} emoji={p.emoji} id={p.producto_id} className="h-10 w-10 text-xl" /><div className="min-w-0"><p className="font-semibold">{p.nombre} {p.metodo === 'SIMILARES' && <span className="badge ml-1 bg-sky-100 text-[10px] text-sky-700">nuevo</span>}</p><p className="text-xs text-slate-400">{p.categoria}</p>{p.explicacion && <p className="mt-0.5 max-w-md text-xs leading-snug text-violet-700">{p.explicacion}</p>}</div></div></td>
                    <td className="text-center text-slate-600">{n(p.promedio_semanal)}</td>
                    <td className="text-center">{p.cantidad === null ? <span className="text-xs text-slate-400">historial insuficiente</span> : <span className="font-extrabold text-violet-700">{n(p.cantidad)} {sube && <span className="text-xs text-amber-600">▲</span>}</span>}</td>
                    <td className="text-center text-xs text-slate-500">{p.cantidad === null ? '—' : `${n(p.limite_inferior)} – ${n(p.limite_superior)}`}</td>
                    <td className="text-center font-semibold">{p.stock_actual}</td>
                    <td className="text-center">{p.sugerida ? <span className="badge bg-amber-100 text-sm text-amber-800">{p.sugerida} {plural(p.sugerida, p.unidad)}</span> : p.cantidad !== null ? <span className="badge bg-emerald-50 text-emerald-700">Stock suficiente</span> : '—'}</td>
                    <td className="text-right"><span className="text-xs font-semibold text-brand-600">Ver gráfico →</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {sel && <DetalleProducto id={sel} onCerrar={() => setSel(null)} />}
      <Modal abierto={info} onCerrar={() => setInfo(false)} titulo="¿Cómo predice EmprenD?" ancho="max-w-2xl">
        <div className="space-y-3 text-sm leading-relaxed text-slate-600">
          <p>EmprenD sigue la metodología <b>CRISP-DM</b>. Cada semana agrupa tus ventas por producto y construye variables como las ventas de las últimas cuatro semanas, sus promedios, la semana del año, los feriados y festividades, y los días de cobro de sueldos.</p>
          <p>Con esos datos compara tres modelos: un <b>promedio móvil de 4 semanas</b> (referencia), <b>Random Forest</b> y <b>XGBoost</b>. Las últimas {m?.semanas_prueba ?? 8} semanas se reservan como prueba: el modelo nunca las ve durante el entrenamiento, así medimos su precisión real.</p>
          <p>Solo se publica un modelo de Machine Learning si reduce el error (WAPE) en al menos 15 % frente a la referencia. Así nunca usarás un modelo peor que una regla sencilla.</p>
          <p>La <b>compra sugerida</b> es: demanda estimada + inventario de seguridad − stock actual, redondeada al tamaño del paquete del proveedor. El inventario de seguridad depende del error que el modelo tuvo con ese producto.</p>
          <p className="rounded-xl bg-amber-50 p-3 text-amber-800">La predicción es un apoyo. La decisión final de compra siempre es tuya.</p>
        </div>
      </Modal>
    </>
  )
}
