import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import clsx from 'clsx'
import { ArrowLeft, Bike, Clock, MapPin, MessageCircle, Phone, Share2, Star } from 'lucide-react'
import { abrirWhatsApp, urlTiendaNegocio } from '@/lib/whatsapp'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Cargando, Estrellas, Vacio } from '@/components/ui'
import { api, mensajeError, type Pagina } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { fecha } from '@/lib/formato'
import { TarjetaProducto, type NegocioPub, type ProductoTienda } from './Tienda'

type Resena = { id: number; calificacion: number; comentario: string; fecha: string; comprador_nombre: string }

export default function NegocioPublico() {
  const { id } = useParams()
  const { usuario } = useAuth()
  const qc = useQueryClient()
  const [estrellas, setEstrellas] = useState(5)
  const [comentario, setComentario] = useState('')
  const { data: ng, isLoading } = useQuery({ queryKey: ['negocio-pub', id], queryFn: async () => (await api.get<NegocioPub>(`/tienda/negocios/${id}/`)).data })
  const { data: prods } = useQuery({ queryKey: ['negocio-prods', id], queryFn: async () => (await api.get<Pagina<ProductoTienda>>('/tienda/productos/', { params: { negocio: id, page_size: 100 } })).data })
  const { data: resenas } = useQuery({ queryKey: ['resenas', id], queryFn: async () => (await api.get<Resena[]>(`/tienda/negocios/${id}/resenas/`)).data })
  const enviar = useMutation({
    mutationFn: async () => (await api.post('/resenas/', { negocio: Number(id), calificacion: estrellas, comentario })).data,
    onSuccess: () => { toast.success('¡Gracias por tu reseña!'); setComentario(''); qc.invalidateQueries({ queryKey: ['resenas', id] }); qc.invalidateQueries({ queryKey: ['negocio-pub', id] }) },
    onError: (e) => toast.error(mensajeError(e)),
  })

  if (isLoading) return <div className="pt-24"><Cargando /></div>
  if (!ng) return <div className="pt-24"><Vacio titulo="Negocio no encontrado" accion={<Link to="/tienda" className="btn-primary">Volver a la tienda</Link>} /></div>

  return (
    <div className="pt-[72px]">
      <section className="relative overflow-hidden bg-ink-900 text-white">
        <div className="rombos absolute inset-0 opacity-40" />
        <div className="relative mx-auto max-w-7xl px-5 py-12">
          <Link to="/tienda" className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white"><ArrowLeft className="h-4 w-4" /> Tienda</Link>
          <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="grid h-24 w-24 place-items-center rounded-3xl bg-gradient-to-br from-brand-400 to-teal-700 text-4xl font-extrabold">{ng.nombre[0]}</div>
            <div>
              <p className="text-sm font-semibold text-brand-300">{ng.rubro_nombre}</p>
              <h1 className="text-3xl font-extrabold sm:text-4xl">{ng.nombre}</h1>
              <p className="mt-2 max-w-2xl text-slate-300">{ng.descripcion}</p>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300">
                <span className="flex items-center gap-1.5"><Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {ng.calificacion.toFixed(1)} · {ng.n_resenas} reseñas</span>
                <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" /> {ng.direccion || ng.zona}, {ng.ciudad}</span>
                <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" /> {ng.horario}</span>
                {ng.telefono && <span className="flex items-center gap-1.5"><Phone className="h-4 w-4" /> {ng.telefono}</span>}
                {ng.acepta_delivery && <span className="flex items-center gap-1.5"><Bike className="h-4 w-4" /> Envío a domicilio</span>}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {ng.telefono && (
                  <button id="btn-whatsapp-negocio" className="btn bg-[#25D366] text-white hover:bg-[#1ebe5b]" onClick={() => abrirWhatsApp(`Hola ${ng.nombre}, vi su tienda en EmprenD y quiero hacer una consulta.`, ng.telefono)}>
                    <MessageCircle className="h-4 w-4" /> Escribir por WhatsApp
                  </button>
                )}
                <button id="btn-compartir-catalogo" className="btn bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20" onClick={() => abrirWhatsApp(`Mira el catálogo de ${ng.nombre} en EmprenD: ${urlTiendaNegocio(ng.id)}`)}>
                  <Share2 className="h-4 w-4" /> Compartir catálogo
                </button>
              </div>
            </div>
          </div>
        </div>
        <div className="aguayo h-1.5" />
      </section>
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 lg:grid-cols-[1fr_340px]">
        <div>
          <h2 className="mb-4 text-xl font-bold text-ink-900">Productos ({prods?.count ?? 0})</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{prods?.results.map((p) => <TarjetaProducto key={p.id} p={p} />)}</div>
        </div>
        <aside className="space-y-4">
          <div className="card p-5">
            <h3 className="font-bold text-ink-900">Opiniones de clientes</h3>
            {usuario?.rol === 'COMPRADOR' && (
              <div className="mt-4 rounded-2xl bg-slate-50 p-4">
                <p className="text-sm font-semibold">Califica este negocio</p>
                <div className="mt-2 flex gap-1">{[1, 2, 3, 4, 5].map((i) => (
                  <button key={i} onClick={() => setEstrellas(i)} className={clsx('text-2xl', i <= estrellas ? 'text-amber-400' : 'text-slate-300')}>★</button>
                ))}</div>
                <textarea rows={2} className="input mt-2" placeholder="Cuéntanos tu experiencia" value={comentario} onChange={(e) => setComentario(e.target.value)} />
                <button className="btn-primary btn-sm mt-2 w-full" onClick={() => enviar.mutate()} disabled={enviar.isPending}>Publicar reseña</button>
              </div>
            )}
            <div className="mt-4 space-y-4">
              {!resenas?.length && <p className="text-sm text-slate-500">Aún no hay reseñas.</p>}
              {resenas?.map((r) => (
                <div key={r.id} className="border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between"><p className="text-sm font-semibold">{r.comprador_nombre}</p><Estrellas valor={r.calificacion} /></div>
                  <p className="mt-1 text-sm text-slate-600">{r.comentario}</p>
                  <p className="mt-1 text-xs text-slate-400">{fecha(r.fecha)}</p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
