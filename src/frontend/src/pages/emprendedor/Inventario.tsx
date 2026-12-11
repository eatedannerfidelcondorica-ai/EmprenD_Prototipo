import { useAuth } from '@/lib/auth'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownCircle, ArrowUpCircle, PackagePlus, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Cargando, Encabezado, Modal, Paginacion, Spinner, Vacio } from '@/components/ui'
import { api, mensajeError, type Pagina } from '@/lib/api'
import { fecha, plural } from '@/lib/formato'
import type { Producto } from './NuevaVenta'

type Mov = { id: number; producto: number; producto_nombre: string; tipo: string; cantidad: number; costo_unitario: string | null; motivo: string; fecha: string; usuario_nombre: string }
const TIPOS: Record<string, { t: string; c: string }> = {
  ENTRADA: { t: 'Ingreso', c: 'bg-emerald-100 text-emerald-700' }, SALIDA: { t: 'Venta', c: 'bg-slate-100 text-slate-600' },
  AJUSTE: { t: 'Ajuste', c: 'bg-amber-100 text-amber-800' }, DEVOLUCION: { t: 'Devolución', c: 'bg-sky-100 text-sky-700' },
}

export default function Inventario() {
  const { usuario } = useAuth()
  const esEmpleado = usuario?.rol === 'EMPLEADO'
  const qc = useQueryClient()
  const [sp] = useSearchParams()
  const [pagina, setPagina] = useState(1)
  const [abierto, setAbierto] = useState(!!sp.get('producto'))
  const [f, setF] = useState({ producto: sp.get('producto') ?? '', tipo: 'ENTRADA', cantidad: sp.get('cantidad') ?? '', costo_unitario: '', motivo: 'Compra a proveedor' })

  const { data, isLoading } = useQuery({ queryKey: ['movimientos', pagina], queryFn: async () => (await api.get<Pagina<Mov>>('/movimientos/', { params: { page: pagina } })).data, placeholderData: keepPreviousData })
  const { data: productos } = useQuery({ queryKey: ['productos-venta'], queryFn: async () => (await api.get<Producto[]>('/productos/', { params: { sin_paginar: 1 } })).data })
  const guardar = useMutation({
    mutationFn: async () => (await api.post('/movimientos/', { ...f, producto: Number(f.producto), cantidad: Number(f.cantidad), costo_unitario: f.costo_unitario || null })).data,
    onSuccess: () => { toast.success('Movimiento registrado. Stock actualizado.'); setAbierto(false); setF({ ...f, cantidad: '', costo_unitario: '' }); ['movimientos', 'productos', 'productos-venta', 'alertas', 'panel', 'contadores'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const prodSel = productos?.find((p) => String(p.id) === f.producto)

  return (
    <>
      <Encabezado titulo="Movimientos de inventario" subtitulo="Ingresos de mercadería, ajustes y salidas por venta."
        acciones={<button className="btn-primary" onClick={() => setAbierto(true)}><PackagePlus className="h-4 w-4" /> Registrar ingreso</button>} />
      <div className="card overflow-hidden">
        {isLoading ? <Cargando /> : !data?.results.length ? <Vacio titulo="Sin movimientos" /> : (
          <>
            <div className="overflow-x-auto"><table className="tabla">
              <thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th className="text-right">Cantidad</th><th>Motivo</th><th>Usuario</th></tr></thead>
              <tbody>{data.results.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap">{fecha(m.fecha, true)}</td>
                  <td className="font-semibold">{m.producto_nombre}</td>
                  <td><span className={`badge ${TIPOS[m.tipo]?.c}`}>{TIPOS[m.tipo]?.t}</span></td>
                  <td className={`text-right font-bold ${m.cantidad > 0 ? 'text-emerald-600' : 'text-slate-600'}`}>
                    <span className="inline-flex items-center gap-1">{m.cantidad > 0 ? <ArrowUpCircle className="h-4 w-4" /> : <ArrowDownCircle className="h-4 w-4" />}{m.cantidad > 0 ? '+' : ''}{m.cantidad}</span></td>
                  <td className="text-slate-600">{m.motivo}</td>
                  <td className="text-slate-500">{m.usuario_nombre}</td>
                </tr>))}</tbody>
            </table></div>
            <Paginacion pagina={pagina} total={data.count} onCambiar={setPagina} />
          </>
        )}
      </div>
      <Modal abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Registrar movimiento"
        pie={<><button className="btn-ghost" onClick={() => setAbierto(false)}>Cancelar</button><button className="btn-primary" disabled={!f.producto || !f.cantidad || guardar.isPending} onClick={() => guardar.mutate()}>{guardar.isPending && <Spinner className="h-4 w-4" />} Guardar</button></>}>
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-2">
            {[['ENTRADA', 'Ingreso de mercadería', PackagePlus], ['AJUSTE', 'Ajuste de inventario', SlidersHorizontal]].filter(([v]) => !esEmpleado || v === 'ENTRADA').map(([v, t, I]) => {
              const Icono = I as typeof PackagePlus
              return <button key={v as string} onClick={() => setF({ ...f, tipo: v as string, motivo: v === 'ENTRADA' ? 'Compra a proveedor' : 'Conteo físico' })} className={`flex items-center gap-2 rounded-xl p-3 text-sm font-semibold ring-2 ${f.tipo === v ? 'bg-brand-50 ring-brand-500' : 'ring-slate-200'}`}><Icono className="h-4 w-4 text-brand-600" />{t as string}</button>
            })}
          </div>
          <div><label className="label">Producto</label>
            <select className="input" value={f.producto} onChange={(e) => setF({ ...f, producto: e.target.value })}><option value="">Seleccione...</option>{productos?.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.nombre} (stock {p.stock_actual})</option>)}</select></div>
          {prodSel?.prediccion && f.tipo === 'ENTRADA' && <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-800">El modelo sugiere comprar <b>{prodSel.prediccion.sugerida}</b> {plural(prodSel.prediccion.sugerida, prodSel.unidad)} para cubrir la demanda de la próxima semana.</p>}
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">{f.tipo === 'AJUSTE' ? 'Cantidad (+ suma, − resta)' : 'Cantidad'}</label><input type="number" className="input" value={f.cantidad} onChange={(e) => setF({ ...f, cantidad: e.target.value })} /></div>
            <div><label className="label">Costo unitario (Bs)</label><input type="number" min={0} step="0.1" className="input" value={f.costo_unitario} onChange={(e) => setF({ ...f, costo_unitario: e.target.value })} /></div>
          </div>
          <div><label className="label">Motivo</label><input className="input" value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })} /></div>
        </div>
      </Modal>
    </>
  )
}
