import clsx from 'clsx'
import {
  Bell, Brain, Building2, ChartLine, ClipboardList, Cpu, FileSpreadsheet, Home, LogOut, Menu, Package, Receipt, ScrollText,
  Settings, ShoppingCart, Store, Users, Wallet, Warehouse, X, type LucideIcon, Inbox, Database, ExternalLink, Tags, CloudOff, RefreshCw,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Logo } from '@/components/ui'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { SelectorIdioma, useT } from '@/lib/i18n'
import { alCambiarPendientes, pendientes, sincronizar } from '@/lib/offline'
import { toast } from 'sonner'

type Item = { a: string; t: string; i: LucideIcon; contador?: 'alertas' | 'pedidos' }
type Grupo = { titulo: string; items: Item[] }

const MENU_EMPRENDEDOR: Grupo[] = [
  { titulo: 'Negocio', items: [
    { a: '/panel', t: 'Resumen', i: Home },
    { a: '/panel/vender', t: 'Nueva venta', i: ShoppingCart },
    { a: '/panel/ventas', t: 'Historial de ventas', i: Receipt },
    { a: '/panel/pedidos', t: 'Pedidos en línea', i: ClipboardList, contador: 'pedidos' },
  ] },
  { titulo: 'Inventario', items: [
    { a: '/panel/productos', t: 'Productos', i: Package },
    { a: '/panel/inventario', t: 'Movimientos', i: Warehouse },
  ] },
  { titulo: 'Inteligencia', items: [
    { a: '/panel/prediccion', t: 'Predicción de demanda', i: Brain },
    { a: '/panel/alertas', t: 'Alertas', i: Bell, contador: 'alertas' },
    { a: '/panel/mercado', t: 'Precios y mercado', i: Tags },
  ] },
  { titulo: 'Gestión', items: [
    { a: '/panel/finanzas', t: 'Finanzas', i: Wallet },
    { a: '/panel/reportes', t: 'Reportes', i: FileSpreadsheet },
    { a: '/panel/configuracion', t: 'Configuración', i: Settings },
  ] },
]

const MENU_EMPLEADO: Grupo[] = [
  { titulo: 'Negocio', items: [
    { a: '/panel/vender', t: 'Nueva venta', i: ShoppingCart },
    { a: '/panel/ventas', t: 'Historial de ventas', i: Receipt },
    { a: '/panel/pedidos', t: 'Pedidos en línea', i: ClipboardList },
  ] },
  { titulo: 'Inventario', items: [
    { a: '/panel/productos', t: 'Productos', i: Package },
    { a: '/panel/inventario', t: 'Movimientos', i: Warehouse },
  ] },
]

const MENU_ADMIN: Grupo[] = [
  { titulo: 'Plataforma', items: [
    { a: '/admin', t: 'Resumen general', i: ChartLine },
    { a: '/admin/negocios', t: 'Emprendimientos', i: Building2 },
    { a: '/admin/usuarios', t: 'Usuarios', i: Users },
  ] },
  { titulo: 'Inteligencia', items: [{ a: '/admin/modelos', t: 'Modelos de ML', i: Cpu }] },
  { titulo: 'Gestión', items: [
    { a: '/admin/prospectos', t: 'Prospectos', i: Inbox },
    { a: '/admin/bitacora', t: 'Bitácora', i: ScrollText },
    { a: '/admin/configuracion', t: 'Mi cuenta', i: Settings },
  ] },
]

export function PanelLayout() {
  const { usuario, salir } = useAuth()
  const [abierto, setAbierto] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  const esAdmin = usuario?.rol === 'ADMINISTRADOR'
  const esEmpleado = usuario?.rol === 'EMPLEADO'
  const menu = esAdmin ? MENU_ADMIN : esEmpleado ? MENU_EMPLEADO : MENU_EMPRENDEDOR
  const { t } = useT()
  const [enLinea, setEnLinea] = useState(navigator.onLine)
  const [nPend, setNPend] = useState(pendientes().length)

  // ventas guardadas sin conexión: se envían solas cuando vuelve la señal
  useEffect(() => {
    const enviar = async () => {
      if (!pendientes().length) return
      const r = await sincronizar()
      if (r.enviadas) toast.success(`Se enviaron ${r.enviadas} venta(s) registradas sin conexión.`)
      if (r.fallidas) toast.error(`${r.fallidas} venta(s) sin conexión no se pudieron registrar. Revise el aviso de la barra superior.`)
    }
    const on = () => { setEnLinea(true); enviar() }
    const off = () => setEnLinea(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    const quitar = alCambiarPendientes(() => setNPend(pendientes().length))
    const reloj = window.setInterval(enviar, 60000)
    enviar()
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); quitar(); window.clearInterval(reloj) }
  }, [])

  const { data: cont } = useQuery({
    queryKey: ['contadores'],
    queryFn: async () => (await api.get('/analitica/panel/')).data.kpis as { alertas: number; pedidos_pendientes: number },
    enabled: !esAdmin && !esEmpleado, refetchInterval: 60000,
  })
  useEffect(() => { setAbierto(false); window.scrollTo(0, 0) }, [loc.pathname])

  const lateral = (
    <div className="flex h-full flex-col bg-ink-900 text-slate-300">
      <div className="flex h-[72px] items-center justify-between px-5">
        <Logo claro />
        <button className="rounded-lg p-1.5 text-slate-400 lg:hidden" onClick={() => setAbierto(false)}><X className="h-5 w-5" /></button>
      </div>
      <div className="mx-4 mb-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-300">{esAdmin ? 'Administración' : esEmpleado ? 'Empleado de' : t('Mi emprendimiento')}</p>
        <p className="truncate text-sm font-bold text-white">{esAdmin ? 'Plataforma EmprenD' : usuario?.negocio_nombre}</p>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {menu.map((g) => (
          <div key={g.titulo}>
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{t(g.titulo)}</p>
            {g.items.map((it) => {
              const n = it.contador === 'alertas' ? cont?.alertas : it.contador === 'pedidos' ? cont?.pedidos_pendientes : 0
              return (
                <NavLink key={it.a} to={it.a} end={it.a === '/panel' || it.a === '/admin'}
                  className={({ isActive }) => clsx('group mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                    isActive ? 'bg-brand-500 text-white shadow-lg shadow-brand-500/20' : 'hover:bg-white/5 hover:text-white')}>
                  <it.i className="h-[18px] w-[18px]" />
                  <span className="flex-1">{t(it.t)}</span>
                  {!!n && <span className="rounded-full bg-sun-500 px-2 py-0.5 text-[10px] font-bold text-ink-950">{n}</span>}
                </NavLink>
              )
            })}
          </div>
        ))}
        {esAdmin && (
          <div>
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">Control total</p>
            <a href="/django-admin/" target="_blank" rel="noreferrer"
              className="mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-white/5 hover:text-white">
              <Database className="h-[18px] w-[18px]" /><span className="flex-1">Editar todas las tablas</span><ExternalLink className="h-3.5 w-3.5 opacity-60" />
            </a>
            <Link to="/tienda" className="mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-white/5 hover:text-white">
              <Store className="h-[18px] w-[18px]" /><span className="flex-1">Ver la tienda en línea</span>
            </Link>
          </div>
        )}
      </nav>
      <div className="aguayo h-1.5 opacity-80" />
      <div className="flex items-center gap-3 p-4">
        <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-500 font-bold text-white">
          {usuario?.nombre?.[0]}{usuario?.apellido?.[0]}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{usuario?.nombre} {usuario?.apellido?.split(' ')[0]}</p>
          <p className="truncate text-xs text-slate-400">{usuario?.email}</p>
        </div>
        <button onClick={async () => { await salir(); nav('/') }} title={t('Cerrar sesión')} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><LogOut className="h-[18px] w-[18px]" /></button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] lg:block">{lateral}</aside>
      {abierto && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setAbierto(false)}>
          <div className="absolute inset-0 bg-ink-950/50" />
          <aside className="absolute inset-y-0 left-0 w-[280px]" onClick={(e) => e.stopPropagation()}>{lateral}</aside>
        </div>
      )}
      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur-md sm:px-8">
          <button className="rounded-lg p-2 text-ink-900 lg:hidden" onClick={() => setAbierto(true)} aria-label="Menú"><Menu className="h-5 w-5" /></button>
          <p className="hidden text-sm text-slate-500 sm:block">
            {new Date().toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          {(!enLinea || nPend > 0) && (
            <button id="aviso-offline" onClick={async () => { const r = await sincronizar(); if (r.enviadas) toast.success(`Se enviaron ${r.enviadas} venta(s).`); else if (!navigator.onLine) toast.info('Sigue sin conexión. Se enviarán solas cuando vuelva la señal.') }}
              className="flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800" title="Ventas guardadas en este dispositivo">
              {enLinea ? <RefreshCw className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
              {!enLinea && t('Sin conexión')}{!enLinea && nPend > 0 && ' · '}{nPend > 0 && `${nPend} ${t('ventas por enviar')}`}
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <SelectorIdioma />
            <Link to="/tienda" className="btn-ghost btn-sm hidden sm:inline-flex"><Store className="h-4 w-4" /> {t('Ver tienda')}</Link>
            {!esAdmin && <Link to="/panel/vender" className="btn-primary btn-sm"><ShoppingCart className="h-4 w-4" /> {t('Vender')}</Link>}
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 sm:p-8"><Outlet /></main>
      </div>
    </div>
  )
}
