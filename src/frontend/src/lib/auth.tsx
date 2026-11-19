import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, tokens } from './api'

export type Rol = 'ADMINISTRADOR' | 'EMPRENDEDOR' | 'COMPRADOR'
export type Usuario = {
  id: number; email: string; nombre: string; apellido: string; telefono: string; rol: Rol
  foto: string | null; negocio_id: number | null; negocio_nombre: string | null
}

type Ctx = {
  usuario: Usuario | null
  cargando: boolean
  ingresar: (email: string, password: string) => Promise<Usuario>
  registrar: (datos: Record<string, unknown>) => Promise<Usuario>
  salir: () => Promise<void>
  recargar: () => Promise<void>
}

const AuthContext = createContext<Ctx | null>(null)

export const rutaInicio = (u: Usuario | null) =>
  !u ? '/' : u.rol === 'ADMINISTRADOR' ? '/admin' : u.rol === 'EMPRENDEDOR' ? '/panel' : '/tienda'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    if (!tokens.access) { setUsuario(null); setCargando(false); return }
    try {
      const { data } = await api.get<Usuario>('/auth/me/')
      setUsuario(data)
    } catch {
      tokens.borrar(); setUsuario(null)
    } finally { setCargando(false) }
  }, [])

  useEffect(() => {
    recargar()
    const fin = () => setUsuario(null)
    window.addEventListener('emprend:sesion-expirada', fin)
    return () => window.removeEventListener('emprend:sesion-expirada', fin)
  }, [recargar])

  const ingresar = async (email: string, password: string) => {
    const { data } = await api.post('/auth/token/', { email, password })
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
