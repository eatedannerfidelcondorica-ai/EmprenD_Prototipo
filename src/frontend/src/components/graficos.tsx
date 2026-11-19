import {
  ArcElement, BarElement, CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip,
  type ChartOptions,
} from 'chart.js'
import { Bar, Doughnut, Line } from 'react-chartjs-2'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Filler, Tooltip, Legend)
ChartJS.defaults.font.family = '"Plus Jakarta Sans Variable", system-ui, sans-serif'
ChartJS.defaults.color = '#64748b'

const fmtBs = (v: number | string) => `Bs ${Number(v).toLocaleString('es-BO', { maximumFractionDigits: 0 })}`

const base: ChartOptions<'line'> = {
  responsive: true, maintainAspectRatio: false,
  interaction: { mode: 'index', intersect: false },
  plugins: { legend: { display: false }, tooltip: { backgroundColor: '#0B1F33', padding: 10, cornerRadius: 10 } },
  scales: {
    x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 14 } },
    y: { grid: { color: '#eef2f6' }, border: { display: false }, beginAtZero: true },
  },
}

export function LineaArea({ etiquetas, valores, moneda = true, alto = 260 }: { etiquetas: string[]; valores: number[]; moneda?: boolean; alto?: number }) {
  return (
    <div style={{ height: alto }}>
      <Line
        data={{
          labels: etiquetas,
          datasets: [{
            data: valores, borderColor: '#14B8A6', borderWidth: 2.5, tension: .35, pointRadius: 0, pointHoverRadius: 5, fill: true,
            backgroundColor: (ctx) => {
              const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, alto)
              g.addColorStop(0, 'rgba(20,184,166,.28)'); g.addColorStop(1, 'rgba(20,184,166,0)')
              return g
            },
          }],
        }}
        options={{
          ...base,
          plugins: { ...base.plugins, tooltip: { ...base.plugins!.tooltip, callbacks: { label: (c) => (moneda ? fmtBs(c.parsed.y ?? 0) : `${c.parsed.y}`) } } },
          scales: { ...base.scales, y: { ...base.scales!.y, suggestedMax: Math.max(0, ...valores) === 0 ? 100 : undefined, ticks: { precision: 0, callback: (v) => (moneda ? fmtBs(v) : v) } } },
        }}
      />
    </div>
  )
}

export function Barras({ etiquetas, valores, color = '#0B1F33', resaltar = -1, moneda = true, alto = 260, horizontal = false }: {
  etiquetas: string[]; valores: number[]; color?: string; resaltar?: number; moneda?: boolean; alto?: number; horizontal?: boolean
}) {
  return (
    <div style={{ height: alto }}>
      <Bar
        data={{
          labels: etiquetas,
          datasets: [{
            data: valores, borderRadius: 8, maxBarThickness: 38,
            backgroundColor: valores.map((_, i) => (i === resaltar ? '#F59E0B' : color)),
          }],
        }}
        options={{
          responsive: true, maintainAspectRatio: false, indexAxis: horizontal ? 'y' : 'x',
          plugins: { legend: { display: false }, tooltip: { backgroundColor: '#0B1F33', padding: 10, cornerRadius: 10,
            callbacks: { label: (c) => (moneda ? fmtBs((horizontal ? c.parsed.x : c.parsed.y) ?? 0) : String(horizontal ? c.parsed.x : c.parsed.y)) } } },
          scales: {
            x: { grid: { display: horizontal, color: '#eef2f6' }, border: { display: false }, ticks: horizontal && moneda ? { callback: (v) => fmtBs(v) } : {} },
            y: { grid: { display: !horizontal, color: '#eef2f6' }, border: { display: false }, beginAtZero: true, suggestedMax: !horizontal && Math.max(0, ...valores) === 0 ? 100 : undefined,
              ticks: !horizontal && moneda ? { precision: 0, callback: (v) => fmtBs(v) } : { precision: 0 } },
          },
        }}
      />
    </div>
  )
}

const PALETA = ['#14B8A6', '#0B1F33', '#F59E0B', '#7C3AED', '#D6336C', '#16A34A', '#0EA5E9', '#94A3B8']

export function Dona({ etiquetas, valores, alto = 240 }: { etiquetas: string[]; valores: number[]; alto?: number }) {
  return (
    <div style={{ height: alto }}>
      <Doughnut
        data={{ labels: etiquetas, datasets: [{ data: valores, backgroundColor: PALETA, borderWidth: 3, borderColor: '#fff' }] }}
        options={{
          responsive: true, maintainAspectRatio: false, cutout: '68%',
          plugins: { legend: { position: 'right', labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, padding: 12 } },
            tooltip: { callbacks: { label: (c) => ` ${c.label}: ${fmtBs(c.parsed)}` } } },
        }}
      />
    </div>
  )
}

/** Ventas reales y pronóstico con su rango de confianza. */
export function Pronostico({ etiquetas, reales, prediccion, inferior, superior, unidad = 'u.', alto = 300 }: {
  etiquetas: string[]; reales: (number | null)[]; prediccion: (number | null)[]; inferior: (number | null)[]; superior: (number | null)[]
  unidad?: string; alto?: number
}) {
  return (
    <div style={{ height: alto }}>
      <Line
        data={{
          labels: etiquetas,
          datasets: [
            { label: 'Rango superior', data: superior, borderWidth: 0, pointRadius: 0, fill: '+1', backgroundColor: 'rgba(245,158,11,.18)' },
            { label: 'Rango inferior', data: inferior, borderWidth: 0, pointRadius: 0, fill: false },
            { label: 'Ventas reales', data: reales, borderColor: '#0B1F33', backgroundColor: '#0B1F33', borderWidth: 2.5, tension: .3, pointRadius: 2.5 },
            { label: 'Pronóstico', data: prediccion, borderColor: '#F59E0B', backgroundColor: '#F59E0B', borderWidth: 2.5, borderDash: [6, 5], pointRadius: 5, tension: .3 },
          ],
        }}
        options={{
          ...base,
          plugins: {
            legend: { display: true, position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, filter: (i) => !i.text.startsWith('Rango') } },
            tooltip: { ...base.plugins!.tooltip, filter: (i) => i.parsed.y !== null && !String(i.dataset.label).startsWith('Rango'),
              callbacks: { label: (c) => ` ${c.dataset.label}: ${Number(c.parsed.y).toFixed(1)} ${unidad}` } },
          },
        }}
      />
    </div>
  )
}
