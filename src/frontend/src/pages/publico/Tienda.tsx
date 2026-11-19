import { keepPreviousData, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { MapPin, Plus, Search, Star, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Cargando, Estrellas, ImagenProducto, Paginacion, Vacio } from '@/components/ui'
import { api, type Pagina } from '@/lib/api'
import { useCarrito } from '@/lib/carrito'
import { Bs } from '@/lib/formato'

export type ProductoTienda = {
  id: number; nombre: string; descripcion: string; unidad: string; precio_venta: string; foto: string | null; emoji: string
  categoria_nombre: string; negocio_id: number; negocio_nombre: string; negocio_rubro: string; stock_actual: number; disponible: boolean
}
export type NegocioPub = {
  id: number; nombre: string; rubro: string; rubro_nombre: string; descripcion: string; direccion: string; zona: string; ciudad: string
  telefono: string; horario: string; logo: string | null; acepta_delivery: boolean; calificacion: number; n_resenas: number; n_productos: number
}

const RUBROS = [['', 'Todos'], ['REGALOS', 'Peluches y regalos'], ['ROPA', 'Ropa y calzado'], ['CELULARES', 'Celulares'],
  ['COMPUTACION', 'Laptops'], ['AUTOMOTRIZ', 'Autos'], ['HOGAR', 'Hogar']]

export function TarjetaProducto({ p }: { p: ProductoTienda }) {
  const { agregar, setAbierto } = useCarrito()
  return (
    <div className="card group flex flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lg">
      <div className="relative">
        <ImagenProducto foto={p.foto} emoji={p.emoji} id={p.id} className="h-40 w-full text-6xl" redondo="rounded-none" />
        {!p.disponible && <span className="badge absolute left-3 top-3 bg-slate-900/80 text-white">Agotado</span>}
        {p.disponible && p.stock_actual <= 5 && <span className="badge absolute left-3 top-3 bg-amber-500 text-white">¡Últimas {p.stock_actual}!</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <Link to={`/tienda/negocio/${p.negocio_id}`} className="truncate text-xs font-semibold text-brand-600 hover:underline">{p.negocio_nombre}</Link>
        <p className="mt-0.5 line-clamp-2 font-bold leading-snug text-ink-900">{p.nombre}</p>
        <p className="text-xs text-slate-500">por {p.unidad}</p>
        <div className="mt-auto flex items-center justify-between pt-3">
          <span className="text-lg font-extrabold text-ink-900">{Bs(p.precio_venta)}</span>
          <button disabled={!p.disponible} title="Agregar al carrito"
            onClick={() => {
              agregar({ id: p.id, nombre: p.nombre, precio: Number(p.precio_venta), emoji: p.emoji, foto: p.foto, negocio_id: p.negocio_id, negocio_nombre: p.negocio_nombre, stock: p.stock_actual })
              toast.success(`${p.nombre} agregado al carrito`, { action: { label: 'Ver carrito', onClick: () => setAbierto(true) } })
            }}
            className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500 text-white shadow-md shadow-brand-500/30 transition hover:bg-brand-600 disabled:bg-slate-200 disabled:shadow-none">
            <Plus className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Tienda() {
  const [q, setQ] = useState('')
  const [qDeb, setQDeb] = useState('')
  const [rubro, setRubro] = useState('')
  const [pagina, setPagina] = useState(1)
  useEffect(() => { const t = setTimeout(() => { setQDeb(q); setPagina(1) }, 300); return () => clearTimeout(t) }, [q])

  const { data, isLoading } = useQuery({
    queryKey: ['tienda', qDeb, rubro, pagina],
    queryFn: async () => (await api.get<Pagina<ProductoTienda>>('/tienda/productos/', { params: { q: qDeb || undefined, rubro: rubro || undefined, page: pagina } })).data,
    placeholderData: keepPreviousData,
  })
  const { data: negocios } = useQuery({ queryKey: ['tienda-negocios'], queryFn: async () => (await api.get<NegocioPub[]>('/tienda/negocios/')).data })

  return (
    <div className="pt-[72px]">
      <section className="relative overflow-hidden bg-ink-900 py-14 text-white">
        <div className="rombos absolute inset-0 opacity-40" />
        <div className="relative mx-auto max-w-7xl px-5">
          <h1 className="text-3xl font-extrabold sm:text-4xl">Tienda EmprenD</h1>
          <p className="mt-2 text-slate-300">Productos de emprendimientos de El Alto, con recojo en tienda o envío a domicilio.</p>
          <div className="relative mt-7 max-w-2xl">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input className="w-full rounded-2xl border-0 bg-white py-4 pl-12 pr-4 text-ink-900 shadow-xl outline-none ring-4 ring-transparent focus:ring-brand-400/40" placeholder="Buscar productos o negocios..." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div className="aguayo absolute inset-x-0 bottom-0 h-1.5" />
      </section>

      <div className="mx-auto max-w-7xl px-5 py-10">
        {!!negocios?.length && (
          <div className="mb-10">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-ink-900"><Store className="h-5 w-5 text-brand-500" /> Emprendimientos</h2>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {negocios.map((ng) => (
                <Link key={ng.id} to={`/tienda/negocio/${ng.id}`} className="card min-w-[250px] p-4 transition hover:shadow-md">
                  <div className="flex items-center gap-3">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-teal-700 text-lg font-extrabold text-white">{ng.nombre[0]}</div>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink-900">{ng.nombre}</p>
                      <p className="text-xs text-slate-500">{ng.rubro_nombre}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span className="flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {ng.calificacion.toFixed(1)} ({ng.n_resenas})</span>
                    <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {ng.zona}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="mb-6 flex flex-wrap gap-2">
          {RUBROS.map(([v, t]) => (
            <button key={v} onClick={() => { setRubro(v); setPagina(1) }} className={clsx('rounded-full px-4 py-2 text-sm font-semibold transition', rubro === v ? 'bg-ink-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300')}>{t}</button>
          ))}
        </div>

        {isLoading ? <Cargando /> : !data?.results.length ? (
          <div className="card"><Vacio icono="🔎" titulo="No encontramos productos" texto="Prueba con otra palabra o elige otra categoría." /></div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {data.results.map((p) => <TarjetaProducto key={p.id} p={p} />)}
            </div>
            <div className="card mt-6"><Paginacion pagina={pagina} total={data.count} onCambiar={setPagina} /></div>
          </>
        )}
      </div>
    </div>
  )
}

export { Estrellas }
