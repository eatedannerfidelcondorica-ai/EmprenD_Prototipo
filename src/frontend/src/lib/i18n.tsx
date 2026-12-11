/**
 * Idiomas de la interfaz: castellano y aymara.
 * La traducción al aymara es una base para el menú y las acciones principales; debe ser revisada
 * por una persona hablante nativa antes de usarse en producción. Si una frase no tiene traducción,
 * se muestra en castellano.
 */
import { createContext, useContext, useState, type ReactNode } from 'react'

export type Idioma = 'es' | 'ay'

const AYMARA: Record<string, string> = {
  // secciones del menú
  'Negocio': 'Alakipäwi',
  'Inventario': 'Yänaka',
  'Inteligencia': 'Amuyt’äwi',
  'Gestión': 'Apnaqäwi',
  // opciones del menú
  'Resumen': 'Taqi uñjäwi',
  'Nueva venta': 'Machaq aljäwi',
  'Historial de ventas': 'Aljäwinaka qillqata',
  'Pedidos en línea': 'Mayiwinaka',
  'Productos': 'Aljañanaka',
  'Movimientos': 'Mantañanaka, mistuñanaka',
  'Predicción de demanda': 'Jutïr aljäwi uñjaña',
  'Alertas': 'Yatiyäwinaka',
  'Precios y mercado': 'Chanipa, qhathu',
  'Finanzas': 'Qullqi',
  'Reportes': 'Yatiyäwi qillqatanaka',
  'Configuración': 'Wakicht’aña',
  'Mi emprendimiento': 'Nayan alakipäwija',
  // barra superior y acciones
  'Ver tienda': 'Qhathu uñjaña',
  'Vender': 'Aljaña',
  'Cerrar sesión': 'Mistuña',
  'Guardar venta': 'Aljäwi imaña',
  'Buscar por nombre o código': 'Sutipampi thaqhaña',
  'Detalle de la venta': 'Aljäwin yänakapa',
  'Vaciar': 'Ch’usaña',
  'Efectivo': 'Qullqi',
  'Tarjeta': 'Tarjeta',
  'unidades': 'yänaka',
  'Todos': 'Taqpacha',
  'Escanear': 'Uñakipaña',
  'Dictar': 'Arsuña',
  'Venta registrada': 'Aljäwi qillqatawa',
  'Registrar otra venta': 'Yaqha aljäwi qillqaña',
  'Sin conexión': 'Jan internetani',
  'ventas por enviar': 'aljäwinaka apayañataki',
  'Toca un producto para agregarlo. El stock se actualiza al guardar.': 'Mä yänak ch’iqt’am yapt’añataki. Imasinxa yänakax machaqt’atawa.',
}

type Ctx = { idioma: Idioma; setIdioma: (i: Idioma) => void; t: (es: string) => string }
const I18n = createContext<Ctx>({ idioma: 'es', setIdioma: () => {}, t: (s) => s })

export function I18nProvider({ children }: { children: ReactNode }) {
  const [idioma, setI] = useState<Idioma>(() => (localStorage.getItem('emprend.idioma') === 'ay' ? 'ay' : 'es'))
  const setIdioma = (i: Idioma) => { localStorage.setItem('emprend.idioma', i); setI(i); document.documentElement.lang = i === 'ay' ? 'ay' : 'es' }
  const t = (es: string) => (idioma === 'ay' ? AYMARA[es] ?? es : es)
  return <I18n.Provider value={{ idioma, setIdioma, t }}>{children}</I18n.Provider>
}

export const useT = () => useContext(I18n)

export function SelectorIdioma({ oscuro = false }: { oscuro?: boolean }) {
  const { idioma, setIdioma } = useT()
  return (
    <div className={`inline-flex rounded-lg p-0.5 text-xs font-bold ring-1 ${oscuro ? 'ring-white/15' : 'ring-slate-200'}`} title="Idioma / Aru">
      {(['es', 'ay'] as const).map((i) => (
        <button key={i} onClick={() => setIdioma(i)} aria-pressed={idioma === i}
          className={`rounded-md px-2 py-1 ${idioma === i ? 'bg-brand-500 text-white' : oscuro ? 'text-slate-400' : 'text-slate-500'}`}>
          {i === 'es' ? 'ES' : 'AY'}
        </button>
      ))}
    </div>
  )
}
