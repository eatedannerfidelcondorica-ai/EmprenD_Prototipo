import axios, { AxiosError } from 'axios'

const ACCESS = 'emprend.access'
const REFRESH = 'emprend.refresh'

export const tokens = {
  get access() { return localStorage.getItem(ACCESS) },
  get refresh() { return localStorage.getItem(REFRESH) },
  guardar(access: string, refresh?: string) {
    localStorage.setItem(ACCESS, access)
    if (refresh) localStorage.setItem(REFRESH, refresh)
  },
  borrar() { localStorage.removeItem(ACCESS); localStorage.removeItem(REFRESH) },
}

export const api = axios.create({ baseURL: '/api/v1', timeout: 60000 })

api.interceptors.request.use((cfg) => {
  const t = tokens.access
  if (t) cfg.headers.Authorization = `Bearer ${t}`
  return cfg
})

let renovando: Promise<string | null> | null = null

async function renovar(): Promise<string | null> {
  const r = tokens.refresh
  if (!r) return null
  try {
    const { data } = await axios.post('/api/v1/auth/token/refresh/', { refresh: r })
    tokens.guardar(data.access, data.refresh)
    return data.access
  } catch (e) {
    // solo se cierra la sesión si el servidor rechazó el token; sin internet se conserva
    if ((e as AxiosError)?.response) tokens.borrar()
    return null
  }
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as (typeof error.config & { _reintento?: boolean }) | undefined
    if (error.response?.status === 401 && original && !original._reintento && !original.url?.includes('auth/token')) {
      original._reintento = true
      renovando = renovando ?? renovar()
      const nuevo = await renovando
      renovando = null
      if (nuevo) {
        original.headers = original.headers ?? {}
        ;(original.headers as Record<string, string>).Authorization = `Bearer ${nuevo}`
        return api(original)
      }
      if (!tokens.refresh) window.dispatchEvent(new Event('emprend:sesion-expirada'))
    }
    return Promise.reject(error)
  },
)

/** Mensaje legible para mostrar al usuario a partir de un error de la API. */
export function mensajeError(e: unknown, defecto = 'Ocurrió un error. Intente de nuevo.'): string {
  const err = e as AxiosError<{ detalle?: string; campos?: Record<string, unknown> }>
  if (!err?.response) return 'No se pudo conectar con el servidor. Verifique que EmprenD esté en ejecución.'
  const d = err.response.data
  if (d?.campos && typeof d.campos === 'object') {
    for (const [campo, v] of Object.entries(d.campos)) {
      const txt = Array.isArray(v) ? String(v[0]) : typeof v === 'string' ? v : ''
      if (txt && campo !== 'non_field_errors') return txt
    }
  }
  return d?.detalle || defecto
}

export async function descargar(url: string, nombre: string) {
  const { data } = await api.get(url, { responseType: 'blob' })
  const href = URL.createObjectURL(data)
  const a = document.createElement('a')
  a.href = href
  a.download = nombre
  a.click()
  URL.revokeObjectURL(href)
}

export type Pagina<T> = { count: number; next: string | null; previous: string | null; results: T[] }
