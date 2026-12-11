/* EmprenD · service worker: permite abrir el sistema sin internet.
   - La interfaz (HTML, JS, CSS, íconos y fotos) se guarda en el dispositivo.
   - Las llamadas a /api/ no se guardan aquí: la app guarda las ventas pendientes y las envía después. */
const VERSION = 'emprend-v1.1.1'
const BASICOS = ['/', '/panel/vender', '/manifest.webmanifest', '/favicon.svg', '/icono-192.png', '/icono-512.png']

self.addEventListener('install', (e) => {
  // se guardan la página y todos los archivos JS/CSS que usa, para que funcione sin internet desde la primera visita
  e.waitUntil(
    caches.open(VERSION).then(async (c) => {
      await c.addAll(BASICOS)
      const html = await (await fetch('/')).text()
      const archivos = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])
      await c.addAll(archivos)
    }).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/django-admin/')) return

  // páginas: primero la red; sin conexión, la copia guardada de la aplicación
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((r) => { const copia = r.clone(); caches.open(VERSION).then((c) => c.put('/', copia)); return r })
        .catch(() => caches.match(req).then((r) => r || caches.match('/')))
    )
    return
  }
  // archivos de la interfaz y fotos: primero la copia guardada, y se actualiza en segundo plano
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/media/') || /\.(png|svg|jpg|jpeg|webp|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((guardada) => {
        const red = fetch(req).then((r) => { if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(req, copia)) } return r }).catch(() => guardada)
        return guardada || red
      })
    )
  }
})
