/**
 * Venta por voz: usa el reconocimiento de voz del navegador (Chrome y Edge, también en Android)
 * y convierte frases como "dos osos grandes y un ramo de rosas" en productos y cantidades.
 */

type Reconocedor = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean
  start(): void; stop(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

export function vozDisponible(): boolean {
  const w = window as unknown as Record<string, unknown>
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition)
}

export function escuchar(onTexto: (t: string) => void, onError: (m: string) => void, onFin: () => void): () => void {
  const w = window as unknown as Record<string, new () => Reconocedor>
  const Clase = w.SpeechRecognition || w.webkitSpeechRecognition
  if (!Clase) { onError('Tu navegador no permite dictar. Usa Google Chrome.'); onFin(); return () => {} }
  const r = new Clase()
  r.lang = 'es-BO'
  r.interimResults = false
  r.maxAlternatives = 1
  r.continuous = false
  r.onresult = (e) => onTexto(e.results[0][0].transcript)
  r.onerror = (e) => onError(e.error === 'not-allowed' ? 'Permite el uso del micrófono para dictar la venta.' : e.error === 'no-speech' ? 'No se escuchó nada. Intenta de nuevo.' : 'No se pudo reconocer la voz.')
  r.onend = onFin
  r.start()
  return () => r.stop()
}

const NUMEROS: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, veinte: 20, treinta: 30, media: 6, docena: 12,
}
const RELLENO = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'con', 'para', 'por', 'favor', 'quiero', 'vende', 'vender', 'dame', 'unidades', 'unidad', 'piezas', 'pieza'])

export function normalizar(t: string): string {
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Quita la "s" final para que "osos" coincida con "oso". */
const raiz = (p: string) => (p.length > 4 && p.endsWith('es') ? p.slice(0, -2) : p.length > 3 && p.endsWith('s') ? p.slice(0, -1) : p)

function palabras(t: string): string[] {
  return normalizar(t).split(' ').filter((p) => p && !RELLENO.has(p)).map(raiz)
}

export type ProductoVoz = { id: number; nombre: string }

/** Devuelve [{producto, cantidad}] a partir de la frase dictada. */
export function interpretar<T extends ProductoVoz>(frase: string, productos: T[]): { producto: T; cantidad: number; dicho: string }[] {
  const partes = normalizar(frase).split(/ y |,| mas | ademas | tambien /).map((s) => s.trim()).filter(Boolean)
  const indices = productos.map((p) => ({ p, pal: palabras(p.nombre) }))
  const res: { producto: T; cantidad: number; dicho: string }[] = []
  for (const parte of partes) {
    const tokens = parte.split(' ')
    let cantidad = 1
    let i = 0
    if (tokens[0] && /^\d+$/.test(tokens[0])) { cantidad = parseInt(tokens[0]); i = 1 }
    else if (tokens[0] && NUMEROS[tokens[0]] !== undefined) {
      cantidad = NUMEROS[tokens[0]]
      i = 1
      if (tokens[0] === 'media' && tokens[1] === 'docena') i = 2
    }
    const buscadas = palabras(tokens.slice(i).join(' '))
    if (!buscadas.length) continue
    let mejor: { p: T; puntos: number } | null = null
    for (const { p, pal } of indices) {
      const comunes = buscadas.filter((b) => pal.some((w) => w === b || (b.length >= 4 && (w.startsWith(b) || b.startsWith(w))))).length
      if (!comunes) continue
      // se premia que coincidan muchas palabras y se castiga que el nombre tenga palabras de más
      const puntos = comunes / buscadas.length + comunes / pal.length * 0.5
      if (!mejor || puntos > mejor.puntos) mejor = { p, puntos }
    }
    if (mejor && mejor.puntos >= 0.5) res.push({ producto: mejor.p, cantidad: Math.max(1, Math.min(cantidad, 999)), dicho: parte })
  }
  return res
}
