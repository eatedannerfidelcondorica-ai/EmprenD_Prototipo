import { useQuery } from '@tanstack/react-query'
import { FileSpreadsheet, Printer } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Barras } from '@/components/graficos'
import { Encabezado, Spinner } from '@/components/ui'
import { api, descargar, mensajeError } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { Bs, haceDiasISO, hoyISO, n } from '@/lib/formato'

export default function Reportes() {
  const { usuario } = useAuth()
  const [desde, setDesde] = useState(haceDiasISO(29))
  const [hasta, setHasta] = useState(hoyISO())
  const [bajando, setBajando] = useState('')
  const { data: panel } = useQuery({ queryKey: ['panel'], queryFn: async () => (await api.get('/analitica/panel/')).data })
  const bajar = async (url: string, nombre: string) => {
    setBajando(nombre)
    try { await descargar(url, nombre); toast.success('Reporte descargado.') } catch (e) { toast.error(mensajeError(e)) } finally { setBajando('') }
  }

  return (
    <>
      <Encabezado titulo="Reportes" subtitulo="Descarga tus datos en Excel o imprime el resumen del negocio."
        acciones={<button className="btn-ghost no-print" onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimir / PDF</button>} />
      <div className="no-print grid gap-4 md:grid-cols-2">
        <div className="card p-6">
          <FileSpreadsheet className="h-8 w-8 text-emerald-600" />
          <h3 className="mt-3 text-lg font-bold">Reporte de ventas</h3>
          <p className="text-sm text-slate-500">Detalle de cada venta con productos, montos, método de pago y canal.</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div><label className="label">Desde</label><input type="date" className="input" value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
            <div><label className="label">Hasta</label><input type="date" className="input" value={hasta} onChange={(e) => setHasta(e.target.value)} /></div>
          </div>
          <button className="btn-primary mt-4" disabled={!!bajando} onClick={() => bajar(`/reportes/ventas.xlsx?desde=${desde}&hasta=${hasta}`, `ventas_${desde}_${hasta}.xlsx`)}>{bajando.startsWith('ventas') && <Spinner className="h-4 w-4" />} Descargar Excel</button>
        </div>
        <div className="card p-6">
          <FileSpreadsheet className="h-8 w-8 text-emerald-600" />
          <h3 className="mt-3 text-lg font-bold">Reporte de inventario y predicción</h3>
          <p className="text-sm text-slate-500">Stock actual, estado de cada producto, demanda estimada para la próxima semana y compra sugerida.</p>
          <button className="btn-primary mt-[88px]" disabled={!!bajando} onClick={() => bajar('/reportes/inventario.xlsx', 'inventario.xlsx')}>{bajando === 'inventario.xlsx' && <Spinner className="h-4 w-4" />} Descargar Excel</button>
        </div>
      </div>
      {panel && (
        <div className="card mt-6 p-8">
          <div className="flex items-start justify-between border-b border-slate-100 pb-4">
            <div><h2 className="text-xl font-extrabold">{panel.negocio.nombre}</h2><p className="text-sm text-slate-500">Resumen generado el {new Date().toLocaleDateString('es-BO')} por {usuario?.nombre}</p></div>
            <p className="text-sm font-bold text-brand-600">EmprenD</p>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
            {[['Ventas del mes', Bs(panel.kpis.ventas_mes)], ['N.° de ventas', n(panel.kpis.n_ventas_mes)], ['Ticket promedio', Bs(panel.kpis.ticket_promedio)], ['Utilidad del mes', Bs(panel.kpis.utilidad_mes)]].map(([t, v]) => (
              <div key={t} className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">{t}</p><p className="text-lg font-extrabold">{v}</p></div>
            ))}
          </div>
          <h3 className="mb-3 mt-6 font-bold">Ventas por semana</h3>
          <Barras etiquetas={panel.semanas.map((s: { semana: string }) => s.semana.slice(5))} valores={panel.semanas.map((s: { total: number }) => s.total)} alto={220} />
          <h3 className="mb-3 mt-6 font-bold">Productos más vendidos (30 días)</h3>
          <table className="tabla"><thead><tr><th>Producto</th><th className="text-right">Unidades</th><th className="text-right">Total</th></tr></thead>
            <tbody>{panel.top_productos.map((p: { id: number; nombre: string; unidades: number; total: number }) => <tr key={p.id}><td>{p.nombre}</td><td className="text-right">{n(p.unidades)}</td><td className="text-right font-semibold">{Bs(p.total)}</td></tr>)}</tbody></table>
        </div>
      )}
    </>
  )
}
