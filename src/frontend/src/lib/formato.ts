const bs = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 1 })

export const Bs = (v: number | string | null | undefined) => `Bs ${bs.format(Number(v ?? 0))}`
export const n = (v: number | string | null | undefined) => num.format(Number(v ?? 0))
export const BsCorto = (v: number) => (Math.abs(v) >= 1000 ? `Bs ${num.format(v / 1000)} mil` : Bs(v))

export function fecha(iso?: string | null, conHora = false) {
  if (!iso) return '—'
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  return d.toLocaleDateString('es-BO', {
    day: '2-digit', month: 'short', year: 'numeric',
    ...(conHora ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

export function semana(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(`${iso}T12:00:00`)
  const f = new Date(d)
  f.setDate(d.getDate() + 6)
  const o: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }
  return `${d.toLocaleDateString('es-BO', o)} – ${f.toLocaleDateString('es-BO', o)}`
}

export const hoyISO = () => new Date().toLocaleDateString('en-CA')
export const haceDiasISO = (d: number) => {
  const x = new Date()
  x.setDate(x.getDate() - d)
  return x.toLocaleDateString('en-CA')
}

export const ESTADO_PEDIDO: Record<string, { txt: string; cls: string }> = {
  PENDIENTE: { txt: 'Pendiente', cls: 'bg-amber-100 text-amber-800' },
  CONFIRMADO: { txt: 'Confirmado', cls: 'bg-sky-100 text-sky-800' },
  EN_CAMINO: { txt: 'En camino', cls: 'bg-violet-100 text-violet-800' },
  ENTREGADO: { txt: 'Entregado', cls: 'bg-emerald-100 text-emerald-800' },
  CANCELADO: { txt: 'Cancelado', cls: 'bg-slate-200 text-slate-600' },
}

export const ESTADO_STOCK: Record<string, { txt: string; cls: string }> = {
  CRITICO: { txt: 'Crítico', cls: 'bg-rose-100 text-rose-700' },
  BAJO: { txt: 'Bajo', cls: 'bg-amber-100 text-amber-800' },
  NORMAL: { txt: 'Normal', cls: 'bg-emerald-100 text-emerald-700' },
}

/** "24 unidades", "1 par", "3 galones": plural sencillo en español para la unidad de medida. */
export function plural(n: number, unidad: string) {
  if (Math.round(n) === 1 || !unidad) return unidad
  if (/[aeiouáéó]$/i.test(unidad)) return unidad + 's'
  if (/z$/i.test(unidad)) return unidad.slice(0, -1) + 'ces'
  if (/ón$/i.test(unidad)) return unidad.slice(0, -2) + 'ones'
  if (/[a-z]$/i.test(unidad)) return unidad + 'es'
  return unidad
}
