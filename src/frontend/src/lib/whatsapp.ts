/** Utilidades para compartir por WhatsApp sin necesidad de una cuenta de WhatsApp Business. */

/** Normaliza un celular boliviano al formato internacional (591 + 8 dígitos). */
export function numeroBolivia(tel?: string | null): string {
  const d = (tel ?? '').replace(/\D/g, '')
  if (d.length === 8 && /^[67]/.test(d)) return `591${d}`
  if (d.startsWith('591') && d.length === 11) return d
  return d
}

/** Enlace que abre WhatsApp (en el celular o en WhatsApp Web) con el mensaje listo para enviar. */
export function enlaceWhatsApp(texto: string, tel?: string | null): string {
  const n = numeroBolivia(tel)
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`
}

export function abrirWhatsApp(texto: string, tel?: string | null) {
  window.open(enlaceWhatsApp(texto, tel), '_blank', 'noopener')
}

export const urlTiendaNegocio = (id: number | string) => `${window.location.origin}/tienda/negocio/${id}`
