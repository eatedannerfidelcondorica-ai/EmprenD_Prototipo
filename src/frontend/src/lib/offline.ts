/**
 * Ventas sin conexión.
 * Si no hay internet, la venta se guarda en el celular con un identificador único y se envía sola
 * cuando vuelve la señal. El servidor reconoce el identificador y nunca la registra dos veces.
 */
import { api } from './api'

export type VentaPendiente = {
  id_cliente: string
  fecha_hora_cliente: string
  metodo_pago: string
  items: { producto_id: number; cantidad: number }[]
  total: number
  intentos: number
  error?: string
}

const CLAVE = 'emprend.ventas-pendientes'
const CLAVE_PRODUCTOS = 'emprend.productos-cache'
const EVENTO = 'emprend:pendientes'

export function nuevoId(): string {
  if (crypto?.randomUUID) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

export function pendientes(): VentaPendiente[] {
  try { return JSON.parse(localStorage.getItem(CLAVE) || '[]') } catch { return [] }
}

function guardar(lista: VentaPendiente[]) {
  try { localStorage.setItem(CLAVE, JSON.stringify(lista)) } catch { /* almacenamiento lleno */ }
  window.dispatchEvent(new Event(EVENTO))
}

export function agregarPendiente(v: Omit<VentaPendiente, 'intentos'>) {
  guardar([...pendientes(), { ...v, intentos: 0 }])
}

/** Error de red (sin respuesta del servidor): se debe guardar para después. */
export function esErrorDeRed(e: unknown): boolean {
  const err = e as { response?: unknown; code?: string }
  return !navigator.onLine || (!err?.response && err?.code !== 'ERR_CANCELED')
}

let sincronizando = false

/** Envía las ventas pendientes. Devuelve cuántas se registraron. */
export async function sincronizar(): Promise<{ enviadas: number; fallidas: number }> {
  if (sincronizando || !navigator.onLine) return { enviadas: 0, fallidas: 0 }
  sincronizando = true
  let enviadas = 0
  let fallidas = 0
  try {
    for (const v of pendientes()) {
      try {
        await api.post('/ventas/', { id_cliente: v.id_cliente, fecha_hora_cliente: v.fecha_hora_cliente, metodo_pago: v.metodo_pago, items: v.items })
        guardar(pendientes().filter((x) => x.id_cliente !== v.id_cliente))
        enviadas++
      } catch (e) {
        if (esErrorDeRed(e)) break
        // el servidor rechazó la venta (por ejemplo, ya no hay stock): queda marcada para revisión
        const msg = (e as { response?: { data?: { detalle?: string } } })?.response?.data?.detalle ?? 'No se pudo registrar.'
        guardar(pendientes().map((x) => (x.id_cliente === v.id_cliente ? { ...x, intentos: x.intentos + 1, error: msg } : x)))
        fallidas++
      }
    }
  } finally { sincronizando = false }
  return { enviadas, fallidas }
}

export function descartarPendiente(id: string) {
  guardar(pendientes().filter((x) => x.id_cliente !== id))
}

export function alCambiarPendientes(fn: () => void) {
  window.addEventListener(EVENTO, fn)
  return () => window.removeEventListener(EVENTO, fn)
}

/** Copia local de los productos para poder vender sin conexión. */
export function guardarProductos<T>(lista: T[]) {
  try { localStorage.setItem(CLAVE_PRODUCTOS, JSON.stringify(lista)) } catch { /* sin espacio */ }
}
export function productosGuardados<T>(): T[] | null {
  try { const s = localStorage.getItem(CLAVE_PRODUCTOS); return s ? JSON.parse(s) : null } catch { return null }
}
