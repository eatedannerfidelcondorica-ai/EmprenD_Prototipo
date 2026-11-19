import clsx from 'clsx'
import { Loader2, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function Logo({ claro = false, className = '' }: { claro?: boolean; className?: string }) {
  return (
    <Link to="/" className={clsx('flex items-center gap-2.5 font-extrabold tracking-tight', className)}>
      <svg viewBox="0 0 64 64" className="h-9 w-9 shrink-0" aria-hidden>
        <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2DD4C0" /><stop offset="1" stopColor="#0E7490" /></linearGradient></defs>
        <rect width="64" height="64" rx="16" fill={claro ? '#12304D' : '#0B1F33'} />
        <path d="M18 44V20h22v6H25v4h13v6H25v8z" fill="url(#lg)" />
        <path d="M38 44l10-12 4 4-10 12z" fill="#F59E0B" />
        <circle cx="50" cy="20" r="5" fill="#F59E0B" />
      </svg>
      <span className={clsx('text-xl', claro ? 'text-white' : 'text-ink-900')}>
        Empren<span className="text-brand-500">D</span>
      </span>
    </Link>
  )
}

export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={clsx('animate-spin', className)} />
}

export function Cargando({ texto = 'Cargando...' }: { texto?: string }) {
  return (
    <div className="flex h-60 flex-col items-center justify-center gap-3 text-slate-500">
      <Spinner className="h-7 w-7 text-brand-500" />
      <span className="text-sm">{texto}</span>
    </div>
  )
}

export function Vacio({ icono, titulo, texto, accion }: { icono?: ReactNode; titulo: string; texto?: string; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div className="mb-1 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-2xl text-slate-500">{icono ?? '📭'}</div>
      <p className="font-semibold text-slate-700">{titulo}</p>
      {texto && <p className="max-w-sm text-sm text-slate-500">{texto}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  )
}

export function Modal({ abierto, onCerrar, titulo, children, ancho = 'max-w-lg', pie }: {
  abierto: boolean; onCerrar: () => void; titulo: ReactNode; children: ReactNode; ancho?: string; pie?: ReactNode
}) {
  useEffect(() => {
    if (!abierto) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', k)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [abierto, onCerrar])
  if (!abierto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onCerrar}>
      <div className={clsx('flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl', ancho)}
        onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal>
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h3 className="text-lg font-bold text-ink-900">{titulo}</h3>
          <button onClick={onCerrar} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Cerrar"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {pie && <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4">{pie}</div>}
      </div>
    </div>
  )
}

export function Encabezado({ titulo, subtitulo, acciones }: { titulo: string; subtitulo?: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 sm:text-[28px]">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-sm text-slate-500">{subtitulo}</p>}
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </div>
  )
}

export function Stat({ titulo, valor, detalle, icono, tono = 'brand', tendencia }: {
  titulo: string; valor: ReactNode; detalle?: ReactNode; icono: ReactNode; tono?: 'brand' | 'sun' | 'rose' | 'ink' | 'violet'
  tendencia?: number | null
}) {
  const tonos = {
    brand: 'bg-brand-50 text-brand-600', sun: 'bg-amber-50 text-amber-600', rose: 'bg-rose-50 text-rose-600',
    ink: 'bg-slate-100 text-ink-800', violet: 'bg-violet-50 text-violet-600',
  }
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <p className="text-[13px] font-medium text-slate-500">{titulo}</p>
        <div className={clsx('grid h-10 w-10 place-items-center rounded-xl', tonos[tono])}>{icono}</div>
      </div>
      <p className="mt-2 text-2xl font-extrabold tracking-tight text-ink-900">{valor}</p>
      <div className="mt-1 flex items-center gap-2 text-xs">
        {tendencia !== undefined && tendencia !== null && (
          <span className={clsx('badge', tendencia >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700')}>
            {tendencia >= 0 ? '▲' : '▼'} {Math.abs(tendencia).toFixed(1)} %
          </span>
        )}
        {detalle && <span className="text-slate-500">{detalle}</span>}
      </div>
    </div>
  )
}

const FONDOS = ['from-teal-100 to-cyan-50', 'from-amber-100 to-orange-50', 'from-rose-100 to-pink-50', 'from-violet-100 to-indigo-50',
  'from-lime-100 to-emerald-50', 'from-sky-100 to-blue-50']

export function ImagenProducto({ foto, emoji, id, className = 'h-12 w-12 text-2xl', redondo = 'rounded-xl' }: {
  foto?: string | null; emoji?: string; id: number; className?: string; redondo?: string
}) {
  const [falla, setFalla] = useState(false)
  if (foto && !falla)
    return <img src={foto} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFalla(true)}
      className={clsx('shrink-0 bg-slate-100 object-cover', className, redondo)} />
  return (
    <div className={clsx('grid shrink-0 place-items-center bg-gradient-to-br', FONDOS[id % FONDOS.length], className, redondo)}>
      <span>{emoji || '📦'}</span>
    </div>
  )
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx('badge', className)}>{children}</span>
}

export function Estrellas({ valor, tam = 'text-sm' }: { valor: number; tam?: string }) {
  return (
    <span className={clsx('tracking-tight', tam)} aria-label={`${valor.toFixed(1)} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= Math.round(valor) ? 'text-amber-400' : 'text-slate-300'}>★</span>)}
    </span>
  )
}

export function Paginacion({ pagina, total, porPagina = 20, onCambiar }: { pagina: number; total: number; porPagina?: number; onCambiar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina))
  if (paginas <= 1) return null
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
      <span>Página {pagina} de {paginas} · {total} registros</span>
      <div className="flex gap-2">
        <button className="btn-ghost btn-sm" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}>Anterior</button>
        <button className="btn-ghost btn-sm" disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)}>Siguiente</button>
      </div>
    </div>
  )
}
