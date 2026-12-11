import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, tokens } from './api'

export type Rol = 'ADMINISTRADOR' | 'EMPRENDEDOR' | 'COMPRADOR' | 'EMPLEADO'
export type Usuario = {
  id: number; email: string; nombre: string; apellido: string; telefono: string; rol: Rol
  foto: string | null; negocio_id: number | null; negocio_nombre: string | null
  negocio_qr?: string | null; negocio_telefono?: string; dos_pasos?: boolean
}

type Ctx = {
  usuario: Usuario | null
  cargando: boolean
  /** Devuelve null cuando la cuenta pide el código de verificación en dos pasos. */
  ingresar: (email: string, password: string, codigo?: string) => Promise<Usuario | null>
  registrar: (datos: Record<string, unknown>) => Promise<Usuario>
  salir: () => Promise<void>
  recargar: () => Promise<void>
}

const AuthContext = createContext<Ctx | null>(null)

export const rutaInicio = (u: Usuario | null) =>
  !u ? '/' : u.rol === 'ADMINISTRADOR' ? '/admin' : u.rol === 'EMPRENDEDOR' ? '/panel' : u.rol === 'EMPLEADO' ? '/panel/vender' : '/tienda'

// copia del usuario en el dispositivo: permite seguir vendiendo si se abre la app sin internet
const COPIA = 'emprend.usuario'
const leerCopia = (): Usuario | null => { try { return JSON.parse(localStorage.getItem(COPIA) || 'null') } catch { return null } }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuarioEstado] = useState<Usuario | null>(null)
  const setUsuario = useCallback((u: Usuario | null) => {
    if (u) localStorage.setItem(COPIA, JSON.stringify(u)); else localStorage.removeItem(COPIA)
    setUsuarioEstado(u)
  }, [])
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    if (!tokens.access) { setUsuario(null); setCargando(false); return }
    try {
      const { data } = await api.get<Usuario>('/auth/me/')
      setUsuario(data)
    } catch (e) {
      const copia = leerCopia()
      const sinRed = !(e as { response?: unknown })?.response
      if (sinRed && copia) setUsuarioEstado(copia)   // sin internet: se usa la sesión guardada
      else { tokens.borrar(); setUsuario(null) }
    } finally { setCargando(false) }
  }, [setUsuario])

  useEffect(() => {
    recargar()
    const fin = () => setUsuario(null)
    window.addEventListener('emprend:sesion-expirada', fin)
    return () => window.removeEventListener('emprend:sesion-expirada', fin)
  }, [recargar, setUsuario])

  const ingresar = async (email: string, password: string, codigo?: string) => {
    const { data } = await api.post('/auth/token/', codigo ? { email, password, codigo } : { email, password })
    if (data.requiere_2fa && !data.access) return null
    tokens.guardar(data.access, data.refresh)
    setUsuario(data.usuario)
    return data.usuario as Usuario
  }
  const registrar = async (datos: Record<string, unknown>) => {
    const { data } = await api.post('/auth/registro/', datos)
    tokens.guardar(data.access, data.refresh)
    setUsuario(data.usuario)
    return data.usuario as Usuario
  }
  const salir = async () => {
    try { await api.post('/auth/logout/', { refresh: tokens.refresh }) } catch { /* sin conexión */ }
    tokens.borrar(); setUsuario(null)
  }

  return <AuthContext.Provider value={{ usuario, cargando, ingresar, registrar, salir, recargar }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const c = useContext(AuthContext)
  if (!c) throw new Error('useAuth fuera de AuthProvider')
  return c
}
