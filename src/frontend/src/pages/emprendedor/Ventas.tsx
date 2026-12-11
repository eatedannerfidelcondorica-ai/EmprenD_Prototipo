import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, CloudOff, Download, Eye, Receipt } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useState } from 'react'
import { toast } from 'sonner'
import { Cargando, Encabezado, ImagenProducto, Modal, Paginacion, Vacio } from '@/components/ui'
import { api, descargar, mensajeError, type Pagina } from '@/lib/api'
import { Bs, fecha, haceDiasISO, hoyISO } from '@/lib/formato'

type Venta = {
  registrada_sin_conexion?: boolean
  id: number; fecha_hora: string; total: string; metodo_pago: string; canal: string; anulada: boolean; motivo_anulacion: string
  usuario_nombre: string; n_productos: number
  detalles: { producto: number; producto_nombre: string; emoji: string; foto: string | null; cantidad: number; precio_unitario: string; subtotal: string }[]
}

export default function Ventas() {
  const { usuario } = useAuth()
  const esEmpleado = usuario?.rol === 'EMPLEADO'
  const qc = useQueryClient()
  const [desde, setDesde] = useState(haceDiasISO(6))
  const [hasta, setHasta] = useState(hoyISO())
  const [canal, setCanal] = useState('')
  const [pagina, setPagina] = useState(1)
  const [ver, setVer] = useState<Venta | null>(null)
  const [anular, setAnular] = useState<Venta | null>(null)
  const [motivo, setMotivo] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['ventas', desde, hasta, canal, pagina],
    queryFn: async () => (await api.get<Pagina<Venta>>('/ventas/', { params: { desde, hasta, canal: canal || undefined, page: pagina } })).data,
    placeholderData: keepPreviousData,
  })
  const anulando = useMutation({
    mutationFn: async () => (await api.post(`/ventas/${anular!.id}/anular/`, { motivo })).data,
    onSuccess: () => { toast.success('Venta anulada y stock restituido.'); setAnular(null); setMotivo(''); ['ventas', 'panel', 'productos-venta'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const totalPagina = (data?.results ?? []).filter((v) => !v.anulada).reduce((s, v) => s + Number(v.total), 0)

  return (
    <>
      <Encabezado titulo="Historial de ventas" subtitulo="Consulta, filtra y anula ventas registradas."
        acciones={<button className="btn-ghost" onClick={() => descargar(`/reportes/ventas.xlsx?desde=${desde}&hasta=${hasta}`, `ventas_${desde}_${hasta}.xlsx`).catch((e) => toast.error(mensajeError(e)))}><Download className="h-4 w-4" /> Exportar a Excel</button>} />
      <div className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div><label className="label">Desde</label><input type="date" className="input" value={desde} max={hasta} onChange={(e) => { setDesde(e.target.value); setPagina(1) }} /></div>
        <div><label className="label">Hasta</label><input type="date" className="input" value={hasta} min={desde} onChange={(e) => { setHasta(e.target.value); setPagina(1) }} /></div>
        <div><label className="label">Canal</label>
          <select className="input" value={canal} onChange={(e) => { setCanal(e.target.value); setPagina(1) }}>
            <option value="">Todos</option><option value="TIENDA">Tienda física</option><option value="EN_LINEA">Tienda en línea</option>
          </select></div>
        <div className="ml-auto flex gap-2">
          {[['Hoy', 0], ['7 días', 6], ['30 días', 29]].map(([t, d]) => <button key={t} className="btn-ghost btn-sm" onClick={() => { setDesde(haceDiasISO(d as number)); setHasta(hoyISO()); setPagina(1) }}>{t}</button>)}
        </div>
      </div>
      <div className="card overflow-hidden">
        {isLoading ? <Cargando /> : !data?.results.length ? <Vacio icono={<Receipt />} titulo="No hay ventas en este periodo" /> : (
          <>
            <div className="overflow-x-auto">
              <table className="tabla">
                <thead><tr><th>N.°</th><th>Fecha y hora</th><th>Productos</th><th>Pago</th><th>Canal</th><th className="text-right">Total</th><th>Estado</th><th></th></tr></thead>
                <tbody>
                  {data.results.map((v) => (
                    <tr key={v.id} className={v.anulada ? 'opacity-60' : ''}>
                      <td className="font-semibold">#{v.id}</td>
                      <td className="whitespace-nowrap">{fecha(v.fecha_hora, true)}</td>
                      <td className="max-w-[280px] truncate text-slate-600">{v.detalles.map((d) => `${d.cantidad} ${d.producto_nombre}`).join(', ')}</td>
                      <td>{v.metodo_pago === 'QR' ? 'QR' : v.metodo_pago === 'TARJETA' ? 'Tarjeta' : 'Efectivo'}{v.registrada_sin_conexion && <span title="Registrada sin conexión"><CloudOff className="ml-1 inline h-3.5 w-3.5 text-amber-500" /></span>}</td>
                      <td><span className={`badge ${v.canal === 'EN_LINEA' ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-600'}`}>{v.canal === 'EN_LINEA' ? 'En línea' : 'Tienda'}</span></td>
                      <td className="text-right font-bold">{Bs(v.total)}</td>
                      <td>{v.anulada ? <span className="badge bg-rose-100 text-rose-700">Anulada</span> : <span className="badge bg-emerald-100 text-emerald-700">Válida</span>}</td>
                      <td className="whitespace-nowrap text-right">
                        <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink-900" title="Ver detalle" onClick={() => setVer(v)}><Eye className="h-4 w-4" /></button>
                        {!v.anulada && !esEmpleado && <button className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Anular" onClick={() => setAnular(v)}><Ban className="h-4 w-4" /></button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end border-t border-slate-100 px-4 py-3 text-sm">Total de esta página (válidas): <b className="ml-2">{Bs(totalPagina)}</b></div>
            <Paginacion pagina={pagina} total={data.count} onCambiar={setPagina} />
          </>
        )}
      </div>

      <Modal abierto={!!ver} onCerrar={() => setVer(null)} titulo={`Venta #${ver?.id}`}>
        {ver && (
          <>
            <p className="text-sm text-slate-500">{fecha(ver.fecha_hora, true)} · registrada por {ver.usuario_nombre || '—'}</p>
            {ver.anulada && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">Anulada: {ver.motivo_anulacion}</p>}
            <table className="tabla mt-4"><tbody>
              {ver.detalles.map((d) => <tr key={d.producto}><td><div className="flex items-center gap-2"><ImagenProducto foto={d.foto} emoji={d.emoji} id={d.producto} className="h-8 w-8 text-base" redondo="rounded-lg" />{d.producto_nombre}</div></td><td>{d.cantidad} × {Bs(d.precio_unitario)}</td><td className="text-right font-semibold">{Bs(d.subtotal)}</td></tr>)}
            </tbody></table>
            <p className="mt-4 text-right text-2xl font-extrabold">{Bs(ver.total)}</p>
          </>
        )}
      </Modal>
      <Modal abierto={!!anular} onCerrar={() => setAnular(null)} titulo={`Anular venta #${anular?.id}`}
        pie={<><button className="btn-ghost" onClick={() => setAnular(null)}>Cancelar</button><button className="btn-danger" disabled={!motivo.trim() || anulando.isPending} onClick={() => anulando.mutate()}>Anular venta</button></>}>
        <p className="text-sm text-slate-600">El stock de los productos se devolverá al inventario y la venta no se contará en los indicadores ni en el modelo predictivo.</p>
        <label className="label mt-4">Motivo de la anulación</label>
        <input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: error en la cantidad" />
      </Modal>
    </>
  )
}
