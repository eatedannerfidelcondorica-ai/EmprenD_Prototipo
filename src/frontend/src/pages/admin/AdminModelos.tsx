import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Brain, CheckCircle2, Cpu, Play } from 'lucide-react'
import { toast } from 'sonner'
import { Barras } from '@/components/graficos'
import { Cargando, Encabezado, Spinner, Vacio } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { fecha, n } from '@/lib/formato'
import { NOMBRE_ALGO } from '../emprendedor/Prediccion'

type Comp = { algoritmo: string; nombre: string; mae: number; rmse: number; mape: number | null; wape: number }
type M = {
  id: number; algoritmo: string; version: number; fecha_entrenamiento: string; mae: number; rmse: number; mape: number; wape: number; wape_referencia: number
  mejora_pct: number; n_productos: number; n_registros: number; semanas_prueba: number; comparativa: Comp[]; importancia_variables: { variable: string; importancia: number }[]; activo: boolean
}
const VAR: Record<string, string> = {
  lag_1: 'Ventas semana anterior', lag_2: 'Ventas hace 2 semanas', lag_3: 'Ventas hace 3 semanas', lag_4: 'Ventas hace 4 semanas', media_4: 'Promedio 4 semanas',
  media_8: 'Promedio 8 semanas', desv_4: 'Variabilidad 4 semanas', tendencia: 'Tendencia', media_producto: 'Promedio histórico', semana_sin: 'Semana del año (seno)',
  semana_cos: 'Semana del año (coseno)', mes: 'Mes', eventos: 'Feriados y fiestas', dias_pago: 'Días de cobro de sueldos', pago_lag_1: 'Cobro en semana anterior',
  pago_lag_2: 'Cobro hace 2 semanas', pago_lag_3: 'Cobro hace 3 semanas', pago_lag_4: 'Cobro hace 4 semanas', precio: 'Precio', rubro: 'Rubro del negocio',
}

export default function AdminModelos() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['modelos'], queryFn: async () => (await api.get<M[]>('/admin/modelos/')).data })
  const entrenar = useMutation({
    mutationFn: async () => (await api.post('/admin/modelos/entrenar/')).data,
    onSuccess: (d) => { toast.success(`Modelo entrenado: ${NOMBRE_ALGO[d.modelo.algoritmo]} · ${d.predicciones} predicciones generadas.`); ['modelos', 'panel-admin'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const activo = data?.find((m) => m.activo)
  return (
    <>
      <Encabezado titulo="Modelos de Machine Learning" subtitulo="Entrenamiento, comparación y publicación del modelo de predicción de la demanda (CRISP-DM)."
        acciones={<button className="btn-primary" disabled={entrenar.isPending} onClick={() => entrenar.mutate()}>{entrenar.isPending ? <><Spinner className="h-4 w-4" /> Entrenando modelos...</> : <><Play className="h-4 w-4" /> Entrenar con los datos actuales</>}</button>} />
      {isLoading ? <Cargando /> : !activo ? <div className="card"><Vacio icono={<Cpu />} titulo="Aún no se entrenó ningún modelo" texto="Presione «Entrenar» cuando los negocios tengan al menos 16 semanas de ventas." /></div> : (
        <>
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="card p-6">
              <h3 className="mb-1 flex items-center gap-2 font-bold"><Brain className="h-5 w-5 text-violet-600" /> Comparación de modelos (últimas {activo.semanas_prueba} semanas)</h3>
              <p className="mb-4 text-sm text-slate-500">Se publica el modelo con menor WAPE solo si mejora al menos 15 % a la referencia.</p>
              <table className="tabla">
                <thead><tr><th>Modelo</th><th className="text-right">MAE</th><th className="text-right">RMSE</th><th className="text-right">MAPE</th><th className="text-right">WAPE</th></tr></thead>
                <tbody>{activo.comparativa.map((c) => (
                  <tr key={c.algoritmo} className={c.algoritmo === activo.algoritmo ? 'bg-emerald-50/60' : ''}>
                    <td className="font-semibold">{c.nombre} {c.algoritmo === activo.algoritmo && <CheckCircle2 className="ml-1 inline h-4 w-4 text-emerald-600" />}</td>
                    <td className="text-right">{n(c.mae)}</td><td className="text-right">{n(c.rmse)}</td><td className="text-right">{c.mape === null ? '—' : `${n(c.mape)} %`}</td><td className="text-right font-bold">{n(c.wape)} %</td>
                  </tr>))}</tbody>
              </table>
              <div className="mt-4"><Barras etiquetas={activo.comparativa.map((c) => c.nombre.replace(' (referencia)', ''))} valores={activo.comparativa.map((c) => c.wape)} moneda={false}
                resaltar={activo.comparativa.findIndex((c) => c.algoritmo === activo.algoritmo)} color="#94A3B8" alto={200} /></div>
              <p className="mt-2 text-xs text-slate-500">WAPE (%) por modelo: menos es mejor.</p>
            </div>
            <div className="card p-6">
              <h3 className="mb-4 font-bold">Variables más importantes del modelo</h3>
              {activo.importancia_variables.length ? (
                <Barras horizontal moneda={false} color="#14B8A6" alto={360} etiquetas={activo.importancia_variables.slice(0, 10).map((v) => VAR[v.variable] ?? v.variable)} valores={activo.importancia_variables.slice(0, 10).map((v) => v.importancia)} />
              ) : <p className="text-sm text-slate-500">El modelo de referencia no tiene importancia de variables.</p>}
            </div>
          </div>
          <div className="card mt-6 overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4 font-bold">Historial de entrenamientos</div>
            <table className="tabla">
              <thead><tr><th>Versión</th><th>Fecha</th><th>Algoritmo publicado</th><th className="text-right">WAPE</th><th className="text-right">Referencia</th><th className="text-right">Mejora</th><th className="text-right">Registros</th><th>Estado</th></tr></thead>
              <tbody>{data!.map((m) => (
                <tr key={m.id}>
                  <td className="font-semibold">v{m.version}</td><td>{fecha(m.fecha_entrenamiento, true)}</td><td>{NOMBRE_ALGO[m.algoritmo]}</td>
                  <td className="text-right font-bold">{n(m.wape)} %</td><td className="text-right">{n(m.wape_referencia)} %</td><td className="text-right text-emerald-700">{n(m.mejora_pct)} %</td>
                  <td className="text-right">{n(m.n_registros)}</td>
                  <td>{m.activo ? <span className="badge bg-emerald-100 text-emerald-700">Activo</span> : <span className="badge bg-slate-100 text-slate-500">Archivado</span>}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}
