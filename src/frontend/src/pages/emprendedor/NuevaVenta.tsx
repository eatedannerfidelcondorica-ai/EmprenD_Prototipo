import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { CheckCircle2, CloudOff, CreditCard, Mic, MicOff, Minus, Plus, QrCode, ScanBarcode, Search, ShoppingCart, Trash2, Wallet } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Escaner } from '@/components/Escaner'
import { Cargando, Encabezado, ImagenProducto, Modal, Spinner, Vacio } from '@/components/ui'
import { api, mensajeError } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { Bs } from '@/lib/formato'
import { useT } from '@/lib/i18n'
import { agregarPendiente, esErrorDeRed, guardarProductos, nuevoId, productosGuardados } from '@/lib/offline'
import { escuchar, interpretar, vozDisponible } from '@/lib/voz'

export type Producto = {
  id: number; codigo: string; nombre: string; descripcion: string; categoria: number | null; categoria_nombre: string; unidad: string
  precio_venta: string; costo?: string; stock_actual: number; stock_minimo: number; unidad_compra: number; foto: string | null; foto_url?: string; emoji: string
  publicado: boolean; activo: boolean; estado_stock: 'CRITICO' | 'BAJO' | 'NORMAL'
  prediccion: { semana_inicio: string; cantidad: number; sugerida: number; explicacion?: string } | null
}
type Linea = { p: Producto; cantidad: number }

export default function NuevaVenta() {
  const qc = useQueryClient()
  const { usuario } = useAuth()
  const { t } = useT()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [lineas, setLineas] = useState<Linea[]>([])
  const [metodo, setMetodo] = useState<'EFECTIVO' | 'QR' | 'TARJETA'>('EFECTIVO')
  const [recibido, setRecibido] = useState('')
  const [hecha, setHecha] = useState<null | { id: number | string; total: string; offline?: boolean }>(null)
  const [escaneando, setEscaneando] = useState(false)
  const [oyendo, setOyendo] = useState(false)
  const [dictado, setDictado] = useState('')
  const parar = useRef<() => void>(() => {})

  const { data: productos, isLoading } = useQuery({
    queryKey: ['productos-venta'],
    queryFn: async () => {
      try {
        const d = (await api.get<Producto[]>('/productos/', { params: { sin_paginar: 1 } })).data
        guardarProductos(d)
        return d
      } catch (e) {
        const copia = productosGuardados<Producto>()
        if (esErrorDeRed(e) && copia) return copia     // sin internet: se usa la última lista guardada
        throw e
      }
    },
  })
  useEffect(() => () => parar.current(), [])

  const cats = useMemo(() => [...new Set((productos ?? []).map((p) => p.categoria_nombre).filter(Boolean))], [productos])
  const filtrados = (productos ?? []).filter((p) => (!cat || p.categoria_nombre === cat) && (!q || `${p.nombre} ${p.codigo}`.toLowerCase().includes(q.toLowerCase())))
  const total = lineas.reduce((s, l) => s + Number(l.p.precio_venta) * l.cantidad, 0)
  const cambio = Number(recibido || 0) - total

  const agregar = (p: Producto, n = 1) => {
    if (p.stock_actual <= 0) { toast.error(`${p.nombre} está agotado.`); return }
    setLineas((ls) => {
      const ex = ls.find((l) => l.p.id === p.id)
      const actual = ex?.cantidad ?? 0
      const nueva = Math.min(actual + n, p.stock_actual)
      if (actual + n > p.stock_actual) toast.warning(`Solo hay ${p.stock_actual} unidades de ${p.nombre}.`)
      if (nueva === actual) return ls
      return ex ? ls.map((l) => (l.p.id === p.id ? { ...l, cantidad: nueva } : l)) : [...ls, { p, cantidad: nueva }]
    })
  }
  const setCant = (id: number, c: number) => setLineas((ls) => ls.map((l) => (l.p.id === id ? { ...l, cantidad: Math.max(1, Math.min(c || 1, l.p.stock_actual)) } : l)))

  // ---------------------------------------------------------------- lector de códigos
  const alEscanear = (codigo: string) => {
    const p = (productos ?? []).find((x) => x.codigo.toLowerCase() === codigo.toLowerCase())
    if (p) { agregar(p); setEscaneando(false); toast.success(`${p.nombre} agregado`) }
    else toast.error(`No hay un producto con el código ${codigo}.`)
  }

  // ---------------------------------------------------------------- venta por voz
  const dictar = () => {
    if (oyendo) { parar.current(); return }
    setOyendo(true); setDictado('')
    parar.current = escuchar(
      (texto) => {
        setDictado(texto)
        const res = interpretar(texto, productos ?? [])
        if (!res.length) { toast.error(`No reconocí productos en: "${texto}"`); return }
        res.forEach((r) => agregar(r.producto, r.cantidad))
        toast.success(res.map((r) => `${r.cantidad} × ${r.producto.nombre}`).join(', '))
      },
      (m) => toast.error(m),
      () => setOyendo(false),
    )
  }

  // ---------------------------------------------------------------- guardar (con o sin internet)
  const limpiar = () => { setLineas([]); setRecibido('') }
  const guardar = useMutation({
    mutationFn: async () => {
      const id_cliente = nuevoId()
      const datos = { metodo_pago: metodo, id_cliente, items: lineas.map((l) => ({ producto_id: l.p.id, cantidad: l.cantidad })) }
      try {
        if (!navigator.onLine) throw new Error('sin-conexion')
        return { ...(await api.post('/ventas/', datos, { timeout: 15000 })).data, offline: false }
      } catch (e) {
        if (!esErrorDeRed(e) && navigator.onLine) throw e
        agregarPendiente({ ...datos, fecha_hora_cliente: new Date().toISOString(), total })
        // se descuenta el stock en la copia local para seguir vendiendo sin conexión
        qc.setQueryData<Producto[]>(['productos-venta'], (ps) => {
          const nuevos = (ps ?? []).map((p) => {
            const l = lineas.find((x) => x.p.id === p.id)
            return l ? { ...p, stock_actual: p.stock_actual - l.cantidad } : p
          })
          guardarProductos(nuevos)
          return nuevos
        })
        return { id: id_cliente.slice(0, 8), total: total.toFixed(2), offline: true }
      }
    },
    onSuccess: (v) => {
      setHecha({ id: v.id, total: v.total, offline: v.offline }); limpiar()
      if (!v.offline) ['productos-venta', 'panel', 'alertas', 'contadores', 'ventas', 'productos'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
    },
    onError: (e) => toast.error(mensajeError(e)),
  })

  return (
    <>
      <Encabezado titulo={t('Nueva venta')} subtitulo={t('Toca un producto para agregarlo. El stock se actualiza al guardar.')} />
      <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
        <div className="card p-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input id="buscar-venta" name="buscar" autoFocus className="input pl-10" placeholder={t('Buscar por nombre o código')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <button id="btn-escanear" type="button" className="btn-ghost flex-1 ring-1 ring-slate-200 sm:flex-none" onClick={() => setEscaneando(true)} title="Escanear código de barras">
                <ScanBarcode className="h-5 w-5" /> {t('Escanear')}
              </button>
              {vozDisponible() && (
                <button id="btn-dictar" type="button" onClick={dictar} title="Dictar la venta, por ejemplo: dos osos grandes y un ramo de rosas"
                  className={clsx('btn flex-1 ring-1 sm:flex-none', oyendo ? 'animate-pulse bg-rose-500 text-white ring-rose-500' : 'btn-ghost ring-slate-200')}>
                  {oyendo ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />} {oyendo ? 'Escuchando…' : t('Dictar')}
                </button>
              )}
            </div>
          </div>
          {dictado && <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">Escuché: <i>“{dictado}”</i></p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {['', ...cats].map((c) => <button key={c} onClick={() => setCat(c)} className={clsx('rounded-full px-3 py-1.5 text-xs font-semibold', cat === c ? 'bg-ink-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>{c || t('Todos')}</button>)}
          </div>
          {isLoading ? <Cargando /> : !filtrados.length ? <Vacio titulo="Sin productos" texto="Agrega productos desde el módulo Productos." /> : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {filtrados.map((p) => {
                const en = lineas.find((l) => l.p.id === p.id)
                return (
                  <button key={p.id} id={`prod-${p.id}`} data-nombre={p.nombre} onClick={() => agregar(p)} disabled={p.stock_actual <= 0}
                    className={clsx('relative rounded-2xl p-3 text-left ring-1 transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50', en ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-slate-200')}>
                    {en && <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-brand-500 text-xs font-bold text-white">{en.cantidad}</span>}
                    <ImagenProducto foto={p.foto} emoji={p.emoji} id={p.id} className="h-16 w-full text-4xl" />
                    <p className="mt-2 line-clamp-2 text-sm font-semibold leading-tight text-ink-900">{p.nombre}</p>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-sm font-extrabold text-brand-700">{Bs(p.precio_venta)}</span>
                      <span className={clsx('text-[11px] font-semibold', p.estado_stock === 'NORMAL' ? 'text-slate-400' : 'text-rose-600')}>stock {p.stock_actual}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="card flex h-fit flex-col xl:sticky xl:top-24">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h3 className="flex items-center gap-2 font-bold text-ink-900"><ShoppingCart className="h-5 w-5 text-brand-500" /> {t('Detalle de la venta')}</h3>
            {!!lineas.length && <button onClick={() => setLineas([])} className="text-xs font-semibold text-rose-600">{t('Vaciar')}</button>}
          </div>
          <div className="max-h-[360px] space-y-2 overflow-y-auto p-4">
            {!lineas.length && <p className="py-10 text-center text-sm text-slate-400">Aún no agregaste productos</p>}
            {lineas.map((l) => (
              <div key={l.p.id} className="flex items-center gap-3 rounded-xl p-2 ring-1 ring-slate-100">
                <ImagenProducto foto={l.p.foto} emoji={l.p.emoji} id={l.p.id} className="h-11 w-11 text-2xl" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{l.p.nombre}</p>
                  <p className="text-xs text-slate-500">{Bs(l.p.precio_venta)} c/u</p>
                </div>
                <div className="flex items-center rounded-lg ring-1 ring-slate-200">
                  <button className="p-1.5" onClick={() => setCant(l.p.id, l.cantidad - 1)}><Minus className="h-3.5 w-3.5" /></button>
                  <input id={`cant-${l.p.id}`} name="cantidad" className="w-10 bg-transparent text-center text-sm font-bold outline-none" value={l.cantidad} onChange={(e) => setCant(l.p.id, parseInt(e.target.value))} />
                  <button className="p-1.5" onClick={() => setCant(l.p.id, l.cantidad + 1)}><Plus className="h-3.5 w-3.5" /></button>
                </div>
                <span className="w-20 text-right text-sm font-bold">{Bs(Number(l.p.precio_venta) * l.cantidad)}</span>
                <button onClick={() => setLineas((ls) => ls.filter((x) => x.p.id !== l.p.id))} className="text-slate-300 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
          <div className="space-y-4 border-t border-slate-100 bg-slate-50 p-5">
            <div className="grid grid-cols-3 gap-2">
              {([['EFECTIVO', t('Efectivo'), Wallet], ['QR', 'QR', QrCode], ['TARJETA', t('Tarjeta'), CreditCard]] as const).map(([v, tx, I]) => (
                <button key={v} onClick={() => setMetodo(v)} className={clsx('flex flex-col items-center gap-1 rounded-xl py-2.5 text-xs font-semibold ring-2', metodo === v ? 'bg-white text-brand-700 ring-brand-500' : 'bg-white text-slate-500 ring-transparent')}>
                  <I className="h-4 w-4" />{tx}
                </button>
              ))}
            </div>
            {metodo === 'EFECTIVO' && (
              <div className="flex items-center gap-3">
                <input className="input" type="number" min={0} placeholder="Monto recibido (Bs)" value={recibido} onChange={(e) => setRecibido(e.target.value)} />
                <div className="whitespace-nowrap text-right text-sm"><p className="text-xs text-slate-500">Cambio</p><p className={clsx('font-bold', cambio < 0 ? 'text-rose-600' : 'text-emerald-600')}>{recibido ? Bs(Math.max(cambio, 0)) : '—'}</p></div>
              </div>
            )}
            {metodo === 'QR' && (
              <div id="qr-cobro" className="rounded-2xl bg-white p-4 text-center ring-1 ring-slate-200">
                {usuario?.negocio_qr ? (
                  <>
                    <img src={usuario.negocio_qr} alt="QR de cobro del negocio" className="mx-auto h-44 w-44 rounded-lg object-contain" />
                    <p className="mt-2 text-sm font-semibold text-ink-900">El cliente escanea y paga {Bs(total)}</p>
                    <p className="text-xs text-slate-500">Confirma en la app de tu banco que llegó el pago antes de guardar.</p>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">Sube el QR de cobro de tu banco en <b>Configuración</b> para mostrarlo aquí.</p>
                )}
              </div>
            )}
            <div className="flex items-end justify-between">
              <span className="text-sm text-slate-500">{lineas.reduce((s, l) => s + l.cantidad, 0)} {t('unidades')}</span>
              <span id="total-venta" className="text-3xl font-extrabold text-ink-900">{Bs(total)}</span>
            </div>
            <button id="btn-guardar-venta" className="btn-primary w-full py-3.5 text-base" disabled={!lineas.length || guardar.isPending} onClick={() => guardar.mutate()}>
              {guardar.isPending ? <Spinner className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />} {t('Guardar venta')}
            </button>
          </div>
        </div>
      </div>

      <Escaner abierto={escaneando} onCerrar={() => setEscaneando(false)} onCodigo={alEscanear} />

      <Modal abierto={!!hecha} onCerrar={() => setHecha(null)} titulo={t('Venta registrada')} ancho="max-w-sm"
        pie={<button className="btn-primary w-full" onClick={() => setHecha(null)}>{t('Registrar otra venta')}</button>}>
        <div className="py-4 text-center">
          <div className={clsx('mx-auto grid h-16 w-16 place-items-center rounded-full', hecha?.offline ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600')}>
            {hecha?.offline ? <CloudOff className="h-9 w-9" /> : <CheckCircle2 className="h-9 w-9" />}
          </div>
          <p className="mt-4 text-sm text-slate-500">{hecha?.offline ? 'Guardada en el celular' : `Venta #${hecha?.id}`}</p>
          <p id="total-registrado" className="text-3xl font-extrabold text-ink-900">{Bs(hecha?.total)}</p>
          <p className="mt-2 text-sm text-slate-500">
            {hecha?.offline ? 'No hay internet. La venta se enviará sola cuando vuelva la señal; no se registrará dos veces.' : 'El inventario se actualizó automáticamente.'}
          </p>
        </div>
      </Modal>
    </>
  )
}
