import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type ItemCarrito = {
  id: number; nombre: string; precio: number; emoji: string; foto: string | null
  negocio_id: number; negocio_nombre: string; stock: number; cantidad: number
}

type Ctx = {
  items: ItemCarrito[]
  abierto: boolean
  setAbierto: (v: boolean) => void
  agregar: (i: Omit<ItemCarrito, 'cantidad'>, cant?: number) => void
  cambiar: (id: number, cant: number) => void
  quitar: (id: number) => void
  vaciar: () => void
  total: number
  unidades: number
}

const C = createContext<Ctx | null>(null)
const CLAVE = 'emprend.carrito'

export function CarritoProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ItemCarrito[]>(() => {
    try { return JSON.parse(localStorage.getItem(CLAVE) || '[]') } catch { return [] }
  })
  const [abierto, setAbierto] = useState(false)
  useEffect(() => { localStorage.setItem(CLAVE, JSON.stringify(items)) }, [items])

  const agregar: Ctx['agregar'] = (i, cant = 1) => setItems((xs) => {
    const ex = xs.find((x) => x.id === i.id)
    if (ex) return xs.map((x) => (x.id === i.id ? { ...x, cantidad: Math.min(x.cantidad + cant, i.stock) } : x))
    return [...xs, { ...i, cantidad: Math.min(cant, i.stock) }]
  })
  const cambiar = (id: number, cant: number) =>
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, cantidad: Math.max(1, Math.min(cant, x.stock)) } : x)))
  const quitar = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id))
  const vaciar = () => setItems([])
  const total = items.reduce((s, x) => s + x.precio * x.cantidad, 0)
  const unidades = items.reduce((s, x) => s + x.cantidad, 0)

  return <C.Provider value={{ items, abierto, setAbierto, agregar, cambiar, quitar, vaciar, total, unidades }}>{children}</C.Provider>
}

export function useCarrito() {
  const c = useContext(C)
  if (!c) throw new Error('useCarrito fuera de CarritoProvider')
  return c
}
