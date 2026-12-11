import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Brain, Edit3, ImagePlus, PackagePlus, Plus, ScanBarcode, Search, Tags, Trash2 } from 'lucide-react'
import { Escaner } from '@/components/Escaner'
import { useAuth } from '@/lib/auth'
import { useState } from 'react'
import { toast } from 'sonner'
import { Cargando, Encabezado, ImagenProducto, Modal, Spinner, Vacio } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { Bs, ESTADO_STOCK, plural } from '@/lib/formato'
import type { Producto } from './NuevaVenta'

type Categoria = { id: number; nombre: string; n_productos: number }
const EMOJIS = ['📦', '🧸', '🎁', '🌹', '👕', '👖', '🧥', '👟', '📱', '🎧', '🔋', '🔌', '⌚', '💻', '🖱️', '⌨️', '🎮', '🛢️', '🔧', '🛞', '🚗', '🫖', '🥤', '☕', '🍞', '👔', '🧴', '🎒']
const VACIO = { nombre: '', codigo: '', descripcion: '', categoria: '', unidad: 'unidad', precio_venta: '', costo: '', stock_minimo: '5', unidad_compra: '1', emoji: '📦', foto_url: '', publicado: true, stock_inicial: '0' }

export default function Productos() {
  const { usuario } = useAuth()
  const esEmpleado = usuario?.rol === 'EMPLEADO'
  const [escaneando, setEscaneando] = useState(false)
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState('')
  const [editando, setEditando] = useState<Producto | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [f, setF] = useState<typeof VACIO>(VACIO)
  const [foto, setFoto] = useState<File | null>(null)
  const [borrar, setBorrar] = useState<Producto | null>(null)
  const [cats, setCats] = useState(false)
  const [nuevaCat, setNuevaCat] = useState('')

  const { data, isLoading } = useQuery({ queryKey: ['productos', q, estado], queryFn: async () => (await api.get<Producto[]>('/productos/', { params: { sin_paginar: 1, q: q || undefined, estado: estado || undefined } })).data })
  const { data: categorias } = useQuery({ queryKey: ['categorias'], queryFn: async () => (await api.get<Categoria[]>('/categorias/')).data })
  const refrescar = () => ['productos', 'productos-venta', 'categorias', 'panel'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))

  const abrir = (p?: Producto) => {
    setFoto(null)
    if (p) {
      setEditando(p)
      setF({ nombre: p.nombre, codigo: p.codigo, descripcion: p.descripcion, categoria: p.categoria ? String(p.categoria) : '', unidad: p.unidad, precio_venta: p.precio_venta,
        costo: p.costo ?? '', stock_minimo: String(p.stock_minimo), unidad_compra: String(p.unidad_compra), emoji: p.emoji || '📦', foto_url: p.foto_url || '', publicado: p.publicado, stock_inicial: '0' })
    } else { setEditando(null); setF(VACIO) }
    setNuevo(true)
  }
  const guardar = useMutation({
    mutationFn: async () => {
      const fd = new FormData()
      Object.entries(f).forEach(([k, v]) => { if (k === 'stock_inicial' && editando) return; if (v !== '' || k === 'categoria' || k === 'foto_url') fd.append(k, String(v)) })
      if (foto) fd.append('foto', foto)
      return editando ? (await api.patch(`/productos/${editando.id}/`, fd)).data : (await api.post('/productos/', fd)).data
    },
    onSuccess: () => { toast.success(editando ? 'Producto actualizado.' : 'Producto creado.'); setNuevo(false); refrescar() },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const eliminar = useMutation({
    mutationFn: async () => api.delete(`/productos/${borrar!.id}/`),
    onSuccess: () => { toast.success('Producto dado de baja. Su historial se conserva.'); setBorrar(null); refrescar() },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const crearCat = useMutation({
    mutationFn: async () => (await api.post('/categorias/', { nombre: nuevaCat })).data,
    onSuccess: () => { setNuevaCat(''); qc.invalidateQueries({ queryKey: ['categorias'] }) },
    onError: (e) => toast.error(mensajeError(e)),
  })
  const borrarCat = useMutation({
    mutationFn: async (id: number) => api.delete(`/categorias/${id}/`),
    onSuccess: () => refrescar(),
  })

  return (
    <>
      <Encabezado titulo="Productos" subtitulo={`${data?.length ?? 0} productos activos`}
        acciones={esEmpleado ? undefined : <><button className="btn-ghost" onClick={() => setCats(true)}><Tags className="h-4 w-4" /> Categorías</button><button id="btn-nuevo-producto" className="btn-primary" onClick={() => abrir()}><Plus className="h-4 w-4" /> Nuevo producto</button></>} />
      <div className="card mb-4 flex flex-wrap gap-3 p-4">
        <div className="relative min-w-[240px] flex-1"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input id="buscar-producto" name="buscar" className="input pl-10" placeholder="Buscar producto" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="input w-auto" value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todos los estados</option><option value="CRITICO">Stock crítico</option><option value="BAJO">Stock bajo</option><option value="NORMAL">Normal</option>
        </select>
      </div>
      <div className="card overflow-hidden">
        {isLoading ? <Cargando /> : !data?.length ? <Vacio icono="📦" titulo="Aún no tienes productos" texto="Crea tu primer producto para empezar a vender." accion={<button className="btn-primary" onClick={() => abrir()}><Plus className="h-4 w-4" /> Nuevo producto</button>} /> : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead><tr><th>Producto</th><th>Categoría</th><th className="text-right">Precio</th><th className="text-right">Costo</th><th className="text-center">Stock</th><th className="text-center">Mínimo</th><th>Estado</th><th className="text-center">Demanda próx. semana</th><th></th></tr></thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id}>
                    <td><div className="flex items-center gap-3"><ImagenProducto foto={p.foto} emoji={p.emoji} id={p.id} className="h-10 w-10 text-xl" /><div><p className="font-semibold text-ink-900">{p.nombre}</p><p className="text-xs text-slate-400">{p.codigo}{!p.publicado && ' · oculto en tienda'}</p></div></div></td>
                    <td className="text-slate-600">{p.categoria_nombre || '—'}</td>
                    <td className="text-right font-semibold">{Bs(p.precio_venta)}</td>
                    <td className="text-right text-slate-500">{esEmpleado ? '—' : Bs(p.costo)}</td>
                    <td className="text-center font-bold">{p.stock_actual}</td>
                    <td className="text-center text-slate-500">{p.stock_minimo}</td>
                    <td><span className={`badge ${ESTADO_STOCK[p.estado_stock].cls}`}>{ESTADO_STOCK[p.estado_stock].txt}</span></td>
                    <td className="text-center">{p.prediccion ? <span className="inline-flex items-center gap-1 font-semibold text-violet-700"><Brain className="h-3.5 w-3.5" /> {Math.round(p.prediccion.cantidad)} {plural(p.prediccion.cantidad, p.unidad)}</span> : <span className="text-xs text-slate-400">sin historial</span>}</td>
                    <td className="whitespace-nowrap text-right">{!esEmpleado && <>
                      <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink-900" onClick={() => abrir(p)} title="Editar"><Edit3 className="h-4 w-4" /></button>
                      <button className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" onClick={() => setBorrar(p)} title="Dar de baja"><Trash2 className="h-4 w-4" /></button>
                    </>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal abierto={nuevo} onCerrar={() => setNuevo(false)} titulo={editando ? 'Editar producto' : 'Nuevo producto'} ancho="max-w-2xl"
        pie={<><button className="btn-ghost" onClick={() => setNuevo(false)}>Cancelar</button><button id="btn-guardar-producto" className="btn-primary" disabled={guardar.isPending || !f.nombre || !f.precio_venta} onClick={() => guardar.mutate()}>{guardar.isPending && <Spinner className="h-4 w-4" />} Guardar</button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className="label">Nombre *</label><input id="prod-nombre" name="nombre" className="input" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Ej.: Arroz 1 kg" /></div>
          <div><label className="label">Precio de venta (Bs) *</label><input id="prod-precio" name="precio_venta" type="number" min={0} step="0.1" className="input" value={f.precio_venta} onChange={(e) => setF({ ...f, precio_venta: e.target.value })} /></div>
          <div><label className="label">Costo (Bs)</label><input type="number" min={0} step="0.1" className="input" value={f.costo} onChange={(e) => setF({ ...f, costo: e.target.value })} /></div>
          <div><label className="label">Categoría</label>
            <select className="input" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}><option value="">Sin categoría</option>{categorias?.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></div>
          <div><label className="label">Unidad</label><input className="input" value={f.unidad} onChange={(e) => setF({ ...f, unidad: e.target.value })} placeholder="unidad, kg, litro..." /></div>
          <div><label className="label">Stock mínimo</label><input type="number" min={0} className="input" value={f.stock_minimo} onChange={(e) => setF({ ...f, stock_minimo: e.target.value })} /></div>
          <div><label className="label">Se compra en paquetes de</label><input type="number" min={1} className="input" value={f.unidad_compra} onChange={(e) => setF({ ...f, unidad_compra: e.target.value })} /></div>
          {!editando && <div><label className="label">Stock inicial</label><input id="prod-stock" name="stock_inicial" type="number" min={0} className="input" value={f.stock_inicial} onChange={(e) => setF({ ...f, stock_inicial: e.target.value })} /></div>}
          <div><label className="label">Código de barras (opcional)</label>
            <div className="flex gap-2"><input className="input" value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} placeholder="Se genera solo" />
              <button type="button" className="btn-ghost px-3" title="Escanear con la cámara" onClick={() => setEscaneando(true)}><ScanBarcode className="h-4 w-4" /></button></div></div>
          <div className="sm:col-span-2"><label className="label">Descripción para la tienda</label><textarea rows={2} className="input" value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} /></div>
          <div className="sm:col-span-2">
            <label className="label">Foto del producto</label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="btn-ghost btn-sm cursor-pointer"><ImagePlus className="h-4 w-4" /> {foto ? foto.name : 'Subir foto desde la computadora'}<input type="file" accept="image/*" className="hidden" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} /></label>
              <span className="text-xs text-slate-400">o pega un enlace de imagen:</span>
            </div>
            <input className="input mt-2" value={f.foto_url} onChange={(e) => setF({ ...f, foto_url: e.target.value })} placeholder="https://images.pexels.com/photos/..." />
            <p className="mb-1.5 mt-3 text-xs font-semibold text-slate-500">Ícono de respaldo (se muestra si no hay foto)</p>
            <div className="flex flex-wrap gap-1.5">{EMOJIS.map((e) => <button key={e} type="button" onClick={() => setF({ ...f, emoji: e })} className={`grid h-9 w-9 place-items-center rounded-lg text-xl ${f.emoji === e ? 'bg-brand-100 ring-2 ring-brand-500' : 'bg-slate-50 hover:bg-slate-100'}`}>{e}</button>)}</div>
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-brand-500" checked={f.publicado} onChange={(e) => setF({ ...f, publicado: e.target.checked })} /> Mostrar en la tienda en línea</label>
        </div>
      </Modal>

      <Modal abierto={!!borrar} onCerrar={() => setBorrar(null)} titulo="Dar de baja producto"
        pie={<><button className="btn-ghost" onClick={() => setBorrar(null)}>Cancelar</button><button className="btn-danger" onClick={() => eliminar.mutate()}>Dar de baja</button></>}>
        <p className="text-sm text-slate-600"><b>{borrar?.nombre}</b> dejará de aparecer en ventas y en la tienda. Su historial de ventas se conserva para los reportes y el modelo predictivo.</p>
      </Modal>

      <Modal abierto={cats} onCerrar={() => setCats(false)} titulo="Categorías">
        <div className="flex gap-2"><input className="input" placeholder="Nueva categoría" value={nuevaCat} onChange={(e) => setNuevaCat(e.target.value)} /><button className="btn-primary" disabled={!nuevaCat.trim()} onClick={() => crearCat.mutate()}><PackagePlus className="h-4 w-4" /> Agregar</button></div>
        <ul className="mt-4 divide-y divide-slate-100">
          {categorias?.map((c) => <li key={c.id} className="flex items-center justify-between py-2.5 text-sm"><span>{c.nombre} <span className="text-slate-400">· {c.n_productos} productos</span></span><button className="text-slate-300 hover:text-rose-600" onClick={() => borrarCat.mutate(c.id)}><Trash2 className="h-4 w-4" /></button></li>)}
        </ul>
      </Modal>
      <Escaner abierto={escaneando} onCerrar={() => setEscaneando(false)} titulo="Escanear código del producto" onCodigo={(c) => { setF((x) => ({ ...x, codigo: c })); setEscaneando(false) }} />
    </>
  )
}
