/**
 * Lector de códigos de barras con la cámara del celular o de la laptop.
 * Usa el detector nativo del navegador cuando existe (Chrome en Android) y, si no, la biblioteca ZXing.
 */
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { Camera, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export function Escaner({ abierto, onCodigo, onCerrar, titulo = 'Escanear código de barras' }: {
  abierto: boolean; onCodigo: (codigo: string) => void; onCerrar: () => void; titulo?: string
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')
  const [manual, setManual] = useState('')

  useEffect(() => {
    if (!abierto) return
    setError('')
    let controles: IScannerControls | null = null
    let activo = true
    let ultimo = ''
    const entregar = (c: string) => {
      if (!activo || !c || c === ultimo) return
      ultimo = c
      if (navigator.vibrate) navigator.vibrate(80)
      onCodigo(c)
    }
    const lector = new BrowserMultiFormatReader()
    lector.decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current!, (res) => { if (res) entregar(res.getText()) })
      .then((c) => { controles = c; if (!activo) c.stop() })
      .catch(() => setError('No se pudo abrir la cámara. Revise el permiso de cámara o escriba el código abajo.'))
    return () => { activo = false; controles?.stop() }
  }, [abierto])

  if (!abierto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/70 p-4 sm:items-center" onClick={onCerrar}>
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="flex items-center gap-2 font-bold text-ink-900"><Camera className="h-5 w-5 text-brand-500" /> {titulo}</h3>
          <button onClick={onCerrar} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <div className="relative aspect-[4/3] bg-black">
          <video ref={video} className="h-full w-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-x-10 top-1/2 h-24 -translate-y-1/2 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,.35)]" />
          <div className="pointer-events-none absolute inset-x-12 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-rose-500" />
        </div>
        <div className="space-y-3 p-5">
          {error ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
            : <p className="text-center text-sm text-slate-500">Apunta la cámara al código de barras del producto.</p>}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) { onCodigo(manual.trim()); setManual('') } }}>
            <input className="input" placeholder="O escribe el código" value={manual} onChange={(e) => setManual(e.target.value)} />
            <button className="btn-dark" type="submit">Usar</button>
          </form>
        </div>
      </div>
    </div>
  )
}
