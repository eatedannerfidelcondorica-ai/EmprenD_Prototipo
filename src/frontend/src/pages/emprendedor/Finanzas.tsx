import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownRight, ArrowUpRight, PiggyBank, Plus, Trash2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Cargando, Encabezado, Modal, Paginacion, Stat, Vacio } from '@/components/ui'
import { api, mensajeError, type Pagina } from '@/lib/api'
import { Bs, fecha, hoyISO } from '@/lib/formato'

type Tx = { id: number; tipo: 'INGRESO' | 'EGRESO'; categoria: string; monto: string; descripcion: string; fecha: string }
const CATS = { EGRESO: ['Compras a proveedores', 'Alquiler', 'Servicios', 'Transporte', 'Sueldos', 'Impuestos', 'Otros'], INGRESO: ['Otros ingresos', 'Préstamo', 'Aporte del dueño'] }

export default function Finanzas() {
  const qc = useQueryClient()
  const [pagina, setPagina] = useState(1)
  const [abierto, setAbierto] = useState(false)
  const [f, setF] = useState({ tipo: 'EGRESO' as 'INGRESO' | 'EGRESO', categoria: 'Compras a proveedores', monto: '', descripcion: '', fecha: hoyISO() })
  const { data: panel } = useQuery({ queryKey: ['panel'], queryFn: async () => (await api.get('/analitica/panel/')).data })
  const { data, isLoading } = useQuery({ queryKey: ['tx', pagina], queryFn: async () => (await api.get<Pagina<Tx>>('/transacciones/', { params: { page: pagina } })).data, placeholderData: keepPreviousData })
  const guardar = useMutation({
    mutationFn: async () => (await api.post('/transacciones/', f)).data,
    onSuccess: () => { toast.success('Movimiento registrado.'); setAbierto(false); setF({ ...f, monto: '', descripcion: '' }); qc.invalidateQueries({ queryKey: ['tx'] }); qc.invalidateQueries({ queryKey: ['panel'] }) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const borrar = useMutation({ mutationFn: async (id: number) => api.delete(`/transacciones/${id}/`), onSuccess: () => { qc.invalidateQueries({ queryKey: ['tx'] }); qc.invalidateQueries({ queryKey: ['panel'] }) } })
  const k = panel?.kpis

  return (
    <>
      <Encabezado titulo="Finanzas" subtitulo="Ingresos por ventas, gastos del negocio y utilidad del mes."
        acciones={<button className="btn-primary" onClick={() => setAbierto(true)}><Plus className="h-4 w-4" /> Registrar gasto o ingreso</button>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat titulo="Ventas del mes" valor={Bs(k?.ventas_mes)} icono={<ArrowUpRight className="h-5 w-5" />} />
        <Stat titulo="Ganancia bruta" valor={Bs(k?.ganancia_bruta_mes)} detalle="ventas − costo de productos" icono={<Wallet className="h-5 w-5" />} tono="ink" />
        <Stat titulo="Gastos del mes" valor={Bs(k?.egresos_mes)} icono={<ArrowDownRight className="h-5 w-5" />} tono="rose" />
        <Stat titulo="Utilidad neta del mes" valor={Bs(k?.utilidad_mes)} icono={<PiggyBank className="h-5 w-5" />} tono="violet" />
      </div>
      <div className="card overflow-hidden">
        {isLoading ? <Cargando /> : !data?.results.length ? <Vacio titulo="Sin movimientos registrados" /> : (
          <>
            <table className="tabla"><thead><tr><th>Fecha</th><th>Tipo</th><th>Categoría</th><th>Descripción</th><th className="text-right">Monto</th><th></th></tr></thead>
              <tbody>{data.results.map((t) => (
                <tr key={t.id}>
                  <td>{fecha(t.fecha)}</td>
                  <td><span className={`badge ${t.tipo === 'INGRESO' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{t.tipo === 'INGRESO' ? 'Ingreso' : 'Gasto'}</span></td>
                  <td>{t.categoria}</td><td className="text-slate-600">{t.descripcion}</td>
                  <td className={`text-right font-bold ${t.tipo === 'INGRESO' ? 'text-emerald-600' : 'text-rose-600'}`}>{t.tipo === 'INGRESO' ? '+' : '−'} {Bs(t.monto)}</td>
                  <td className="text-right"><button className="text-slate-300 hover:text-rose-600" onClick={() => borrar.mutate(t.id)}><Trash2 className="h-4 w-4" /></button></td>
                </tr>))}</tbody></table>
            <Paginacion pagina={pagina} total={data.count} onCambiar={setPagina} />
          </>
        )}
      </div>
      <Modal abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Registrar movimiento"
        pie={<><button className="btn-ghost" onClick={() => setAbierto(false)}>Cancelar</button><button className="btn-primary" disabled={!f.monto || guardar.isPending} onClick={() => guardar.mutate()}>Guardar</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-2 sm:col-span-2">
            {(['EGRESO', 'INGRESO'] as const).map((t) => <button key={t} onClick={() => setF({ ...f, tipo: t, categoria: CATS[t][0] })} className={`rounded-xl p-3 text-sm font-semibold ring-2 ${f.tipo === t ? 'bg-brand-50 ring-brand-500' : 'ring-slate-200'}`}>{t === 'EGRESO' ? 'Gasto' : 'Otro ingreso'}</button>)}
          </div>
          <div><label className="label">Categoría</label><select className="input" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>{CATS[f.tipo].map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="label">Monto (Bs)</label><input type="number" min={0} step="0.1" className="input" value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} /></div>
          <div><label className="label">Fecha</label><input type="date" className="input" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></div>
          <div><label className="label">Descripción</label><input className="input" value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} /></div>
        </div>
      </Modal>
    </>
  )
}
