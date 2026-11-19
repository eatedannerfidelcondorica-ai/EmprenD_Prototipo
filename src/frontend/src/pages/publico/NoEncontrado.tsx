import { Link } from 'react-router-dom'
import { Logo } from '@/components/ui'

export default function NoEncontrado() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-ink-950 px-6 text-center text-white">
      <div className="glow absolute inset-0" />
      <div className="relative">
        <div className="mb-10 flex justify-center"><Logo claro /></div>
        <p className="text-8xl font-extrabold text-brand-400">404</p>
        <h1 className="mt-4 text-2xl font-bold">Esta página no existe</h1>
        <p className="mt-2 text-slate-400">Puede que el enlace esté mal escrito o que la página se haya movido.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/" className="btn-primary">Ir al inicio</Link>
          <Link to="/tienda" className="btn bg-white/10 text-white hover:bg-white/20">Ver la tienda</Link>
        </div>
      </div>
      <div className="aguayo absolute inset-x-0 bottom-0 h-2" />
    </div>
  )
}
