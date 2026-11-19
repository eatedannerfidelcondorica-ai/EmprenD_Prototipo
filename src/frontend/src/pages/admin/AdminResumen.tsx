import { useQuery } from '@tanstack/react-query'
import { Brain, Building2, Inbox, Package, Receipt, ShoppingBag, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Barras, LineaArea } from '@/components/graficos'
import { Cargando, Encabezado, Stat } from '@/components/ui'
import { api } from '@/lib/api'
import { Bs, fecha, n } from '@/lib/formato'
import { NOMBRE_ALGO } from '../emprendedor/Prediccion'

type Panel = {
  kpis: Record<string, number>
  meses: { mes: string; total: number; ventas: number }[]
  por_negocio: { id: number; nombre: string; rubro: string; total: number }[]
  modelo: null | { algoritmo: string; version: number; wape: number; mejora_pct: number; fecha: string }
}
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export default function AdminResumen() {
  const { data, isLoading } = useQuery({ queryKey: ['panel-admin'], queryFn: async () => (await api.get<Panel>('/analitica/admin/')).data })
  if (isLoading || !data) return <Cargando />
  const k = data.kpis
  return (
    <>
      <Encabezado titulo="Resumen de la plataforma" subtitulo="Indicadores generales de todos los emprendimientos registrados en EmprenD." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat titulo="Ventas del mes (todos los negocios)" valor={Bs(k.ventas_mes)} detalle={`${n(k.n_ventas_mes)} ventas`} icono={<Receipt className="h-5 w-5" />} />
        <Stat titulo="Emprendimientos activos" valor={k.negocios_activos} detalle={`${k.negocios_suspendidos} suspendidos`} icono={<Building2 className="h-5 w-5" />} tono="ink" />
        <Stat titulo="Usuarios registrados" valor={k.usuarios} detalle={`${k.emprendedores} emprendedores · ${k.compradores} compradores`} icono={<Users className="h-5 w-5" />} tono="violet" />
        <Stat titulo="Pedidos en línea del mes" valor={k.pedidos_mes} detalle={`${k.productos} productos activos`} icono={<ShoppingBag className="h-5 w-5" />} tono="sun" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="card p-6 xl:col-span-2">
          <h3 className="mb-4 font-bold">Ventas mensuales de la plataforma</h3>
          <LineaArea etiquetas={data.meses.map((m) => `${MESES[Number(m.mes.slice(5, 7)) - 1]} ${m.mes.slice(2, 4)}`)} valores={data.meses.map((m) => m.total)} alto={280} />
        </div>
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-2xl bg-ink-900 p-6 text-white">
            <div className="rombos absolute inset-0 opacity-30" />
            <div className="relative">
              <p className="flex items-center gap-2 text-sm font-bold text-brand-300"><Brain className="h-4 w-4" /> Modelo activo</p>
              {data.modelo ? (
                <>
                  <p className="mt-2 text-2xl font-extrabold">{NOMBRE_ALGO[data.modelo.algoritmo]} v{data.modelo.version}</p>
                  <p className="text-sm text-slate-400">Entrenado el {fecha(data.modelo.fecha, true)}</p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-white/5 p-3"><p className="text-xl font-extrabold">{data.modelo.wape} %</p><p className="text-[11px] text-slate-400">WAPE</p></div>
                    <div className="rounded-xl bg-white/5 p-3"><p className="text-xl font-extrabold text-brand-300">+{data.modelo.mejora_pct} %</p><p className="text-[11px] text-slate-400">vs. referencia</p></div>
                  </div>
                </>
              ) : <p className="mt-2 text-slate-300">Sin modelo entrenado</p>}
              <Link to="/admin/modelos" className="btn-primary btn-sm mt-4">Gestionar modelos</Link>
            </div>
          </div>
          <Link to="/admin/prospectos" className="card flex items-center gap-4 p-5 transition hover:shadow-md">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-amber-50 text-amber-600"><Inbox className="h-5 w-5" /></div>
            <div><p className="text-xl font-extrabold">{k.prospectos_nuevos}</p><p className="text-xs text-slate-500">contactos nuevos desde la página principal</p></div>
          </Link>
          <div className="card flex items-center gap-4 p-5">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600"><Package className="h-5 w-5" /></div>
            <div><p className="text-xl font-extrabold">{n(k.productos)}</p><p className="text-xs text-slate-500">productos activos en la plataforma</p></div>
          </div>
        </div>
      </div>
      <div className="card mt-6 p-6">
        <h3 className="mb-4 font-bold">Ventas del mes por emprendimiento</h3>
        <Barras etiquetas={data.por_negocio.map((x) => x.nombre)} valores={data.por_negocio.map((x) => x.total)} horizontal alto={Math.max(180, data.por_negocio.length * 52)} color="#14B8A6" />
      </div>
    </>
  )
}
