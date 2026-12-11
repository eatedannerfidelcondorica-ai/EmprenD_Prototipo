import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import './index.css'
import { Cargando } from '@/components/ui'
import { PanelLayout } from '@/layouts/PanelLayout'
import { PublicoLayout } from '@/layouts/PublicoLayout'
import { AuthProvider, rutaInicio, useAuth, type Rol } from '@/lib/auth'
import { CarritoProvider } from '@/lib/carrito'
import { I18nProvider } from '@/lib/i18n'
import Mercado from '@/pages/emprendedor/Mercado'
import Inicio from '@/pages/publico/Inicio'
import Ingresar from '@/pages/publico/Ingresar'
import Registro from '@/pages/publico/Registro'
import Tienda from '@/pages/publico/Tienda'
import NegocioPublico from '@/pages/publico/NegocioPublico'
import NoEncontrado from '@/pages/publico/NoEncontrado'
import MisPedidos from '@/pages/comprador/MisPedidos'
import Resumen from '@/pages/emprendedor/Resumen'
import NuevaVenta from '@/pages/emprendedor/NuevaVenta'
import Ventas from '@/pages/emprendedor/Ventas'
import Productos from '@/pages/emprendedor/Productos'
import Inventario from '@/pages/emprendedor/Inventario'
import Pedidos from '@/pages/emprendedor/Pedidos'
import Prediccion from '@/pages/emprendedor/Prediccion'
import Alertas from '@/pages/emprendedor/Alertas'
import Finanzas from '@/pages/emprendedor/Finanzas'
import Reportes from '@/pages/emprendedor/Reportes'
import Configuracion from '@/pages/emprendedor/Configuracion'
import AdminResumen from '@/pages/admin/AdminResumen'
import AdminNegocios from '@/pages/admin/AdminNegocios'
import AdminUsuarios from '@/pages/admin/AdminUsuarios'
import AdminModelos from '@/pages/admin/AdminModelos'
import AdminProspectos from '@/pages/admin/AdminProspectos'
import AdminBitacora from '@/pages/admin/AdminBitacora'

// networkMode 'always': sin internet las consultas y guardados no se pausan, fallan rápido y la app usa su copia local
const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15000, networkMode: 'offlineFirst' }, mutations: { networkMode: 'always' } } })

function Protegida({ roles, children }: { roles: Rol[]; children: ReactNode }) {
  const { usuario, cargando } = useAuth()
  const loc = useLocation()
  if (cargando) return <Cargando texto="Verificando sesión..." />
  if (!usuario) return <Navigate to={`/ingresar?siguiente=${encodeURIComponent(loc.pathname)}`} replace />
  if (!roles.includes(usuario.rol)) return <Navigate to={rutaInicio(usuario)} replace />
  return <>{children}</>
}

/** Pantallas solo para el dueño: el empleado vuelve a la pantalla de venta. */
function SoloDueno({ children }: { children: ReactNode }) {
  const { usuario } = useAuth()
  if (usuario?.rol === 'EMPLEADO') return <Navigate to="/panel/vender" replace />
  return <>{children}</>
}

// aplicación instalable y que abre sin conexión (solo en la versión compilada)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}) })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <I18nProvider>
      <AuthProvider>
        <CarritoProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<PublicoLayout />}>
                <Route path="/" element={<Inicio />} />
                <Route path="/tienda" element={<Tienda />} />
                <Route path="/tienda/negocio/:id" element={<NegocioPublico />} />
                <Route path="/mis-pedidos" element={<Protegida roles={['COMPRADOR']}><MisPedidos /></Protegida>} />
              </Route>
              <Route path="/ingresar" element={<Ingresar />} />
              <Route path="/registro" element={<Registro />} />
              <Route path="/panel" element={<Protegida roles={['EMPRENDEDOR', 'EMPLEADO']}><PanelLayout /></Protegida>}>
                <Route index element={<SoloDueno><Resumen /></SoloDueno>} />
                <Route path="vender" element={<NuevaVenta />} />
                <Route path="ventas" element={<Ventas />} />
                <Route path="pedidos" element={<Pedidos />} />
                <Route path="productos" element={<Productos />} />
                <Route path="inventario" element={<Inventario />} />
                <Route path="prediccion" element={<SoloDueno><Prediccion /></SoloDueno>} />
                <Route path="alertas" element={<SoloDueno><Alertas /></SoloDueno>} />
                <Route path="mercado" element={<SoloDueno><Mercado /></SoloDueno>} />
                <Route path="finanzas" element={<SoloDueno><Finanzas /></SoloDueno>} />
                <Route path="reportes" element={<SoloDueno><Reportes /></SoloDueno>} />
                <Route path="configuracion" element={<SoloDueno><Configuracion /></SoloDueno>} />
              </Route>
              <Route path="/admin" element={<Protegida roles={['ADMINISTRADOR']}><PanelLayout /></Protegida>}>
                <Route index element={<AdminResumen />} />
                <Route path="negocios" element={<AdminNegocios />} />
                <Route path="usuarios" element={<AdminUsuarios />} />
                <Route path="modelos" element={<AdminModelos />} />
                <Route path="prospectos" element={<AdminProspectos />} />
                <Route path="bitacora" element={<AdminBitacora />} />
                <Route path="configuracion" element={<Configuracion soloCuenta />} />
              </Route>
              <Route path="*" element={<NoEncontrado />} />
            </Routes>
          </BrowserRouter>
          <Toaster richColors position="top-right" closeButton />
        </CarritoProvider>
      </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>,
)
