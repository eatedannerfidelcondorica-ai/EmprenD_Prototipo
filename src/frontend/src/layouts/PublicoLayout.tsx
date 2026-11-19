import clsx from 'clsx'
import { FileText, LayoutDashboard, LogOut, Menu, Phone, ShoppingBag, ShoppingCart, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { CarritoDrawer } from '@/components/CarritoDrawer'
import { Logo } from '@/components/ui'
import { APP, CREADOR, enlaceWhatsApp } from '@/config'
import { rutaInicio, useAuth } from '@/lib/auth'
import { useCarrito } from '@/lib/carrito'

const ENLACES = [
  { a: '/#funciones', t: 'Funciones' },
  { a: '/#inteligencia', t: 'Machine Learning' },
  { a: '/#roles', t: 'Para quién' },
  { a: '/tienda', t: 'Tienda' },
  { a: '/#contacto', t: 'Contacto' },
]

export function PublicoLayout() {
  const { usuario, salir } = useAuth()
  const { unidades, setAbierto } = useCarrito()
  const [menu, setMenu] = useState(false)
  const [scroll, setScroll] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  const inicio = loc.pathname === '/'
  const oscuro = inicio && !scroll

  useEffect(() => {
    const f = () => setScroll(window.scrollY > 24)
    f(); window.addEventListener('scroll', f)
    return () => window.removeEventListener('scroll', f)
  }, [])
  useEffect(() => {
    setMenu(false)
    if (loc.hash) setTimeout(() => document.querySelector(loc.hash)?.scrollIntoView({ behavior: 'smooth' }), 60)
    else window.scrollTo(0, 0)
  }, [loc.pathname, loc.hash])

  return (
    <div className="min-h-screen">
      <header className={clsx('fixed inset-x-0 top-0 z-40 transition', oscuro ? 'bg-transparent' : 'bg-white/90 shadow-sm backdrop-blur-md')}>
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5">
          <Logo claro={oscuro} />
          <nav className="hidden items-center gap-1 lg:flex">
            {ENLACES.map((e) => (
              <Link key={e.a} to={e.a} className={clsx('rounded-lg px-3.5 py-2 text-sm font-semibold transition',
                oscuro ? 'text-slate-200 hover:bg-white/10 hover:text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-ink-900')}>{e.t}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {(!usuario || usuario.rol === 'COMPRADOR') && (
              <button onClick={() => setAbierto(true)} aria-label="Carrito" className={clsx('relative rounded-xl p-2.5 transition', oscuro ? 'text-white hover:bg-white/10' : 'text-ink-900 hover:bg-slate-100')}>
                <ShoppingCart className="h-5 w-5" />
                {unidades > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-sun-500 px-1 text-[10px] font-bold text-ink-950">{unidades}</span>}
              </button>
            )}
            {usuario ? (
              <div className="hidden items-center gap-2 sm:flex">
                <button onClick={() => nav(usuario.rol === 'COMPRADOR' ? '/mis-pedidos' : rutaInicio(usuario))} className={oscuro ? 'btn bg-white/10 text-white hover:bg-white/20' : 'btn-ghost'}>
                  {usuario.rol === 'COMPRADOR' ? <ShoppingBag className="h-4 w-4" /> : <LayoutDashboard className="h-4 w-4" />}
                  {usuario.rol === 'COMPRADOR' ? 'Mis pedidos' : 'Mi panel'}
                </button>
                <button onClick={async () => { await salir(); nav('/') }} className={clsx('rounded-xl p-2.5', oscuro ? 'text-white hover:bg-white/10' : 'text-slate-500 hover:bg-slate-100')} title="Cerrar sesión"><LogOut className="h-5 w-5" /></button>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to="/ingresar" className={oscuro ? 'btn text-white hover:bg-white/10' : 'btn text-ink-900 hover:bg-slate-100'}>Iniciar sesión</Link>
                <Link to="/registro" className="btn-primary">Regístrate gratis</Link>
              </div>
            )}
            <button className={clsx('rounded-xl p-2.5 lg:hidden', oscuro ? 'text-white' : 'text-ink-900')} onClick={() => setMenu(!menu)} aria-label="Menú">
              {menu ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
        {menu && (
          <div className="border-t border-slate-100 bg-white px-5 pb-5 pt-2 shadow-lg lg:hidden">
            {ENLACES.map((e) => <Link key={e.a} to={e.a} className="block rounded-lg px-3 py-3 font-semibold text-ink-900 hover:bg-slate-50">{e.t}</Link>)}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {usuario ? (
                <>
                  <Link to={usuario.rol === 'COMPRADOR' ? '/mis-pedidos' : rutaInicio(usuario)} className="btn-dark">Mi cuenta</Link>
                  <button onClick={async () => { await salir(); nav('/') }} className="btn-ghost">Salir</button>
                </>
              ) : (
                <>
                  <Link to="/ingresar" className="btn-ghost">Iniciar sesión</Link>
                  <Link to="/registro" className="btn-primary">Regístrate</Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main><Outlet /></main>
      <CarritoDrawer />

      <footer className="relative bg-ink-950 text-slate-300">
        <div className="aguayo h-2" />
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo claro />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              Sistema web con Machine Learning para el monitoreo y control de microemprendimientos mediante el análisis y la predicción de la demanda. Hecho en El Alto, para Bolivia.
            </p>
            <div className="mt-5 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-300">Creador</p>
              <p className="mt-1 font-bold text-white">{CREADOR.nombre}</p>
              <p className="text-sm text-slate-400">{CREADOR.carrera}</p>
              <a href={enlaceWhatsApp()} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-sun-400 hover:text-sun-500">
                <Phone className="h-4 w-4" /> {CREADOR.telefono}
              </a>
            </div>
          </div>
          <div>
            <p className="font-bold text-white">Plataforma</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link to="/#funciones" className="hover:text-white">Funciones</Link></li>
              <li><Link to="/#inteligencia" className="hover:text-white">Predicción con Machine Learning</Link></li>
              <li><Link to="/tienda" className="hover:text-white">Tienda en línea</Link></li>
              <li><Link to="/registro" className="hover:text-white">Crear una cuenta</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-bold text-white">Proyecto</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a href={APP.documento} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:text-white"><FileText className="h-4 w-4" /> Documento del proyecto (PDF)</a></li>
              <li><Link to="/#contacto" className="hover:text-white">Contacto</Link></li>
              <li className="text-slate-500">{CREADOR.ciudad}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 py-5 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} EmprenD · Desarrollado por {CREADOR.nombre}. Todos los derechos reservados.
        </div>
      </footer>
    </div>
  )
}

export function NavTiendaLink() {
  return <NavLink to="/tienda">Tienda</NavLink>
}
