import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// La aplicación compilada se copia a backend/frontend_dist y Django la sirve en el mismo dominio que la API.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:8000', '/media': 'http://127.0.0.1:8000' },
  },
  build: {
    outDir: '../backend/frontend_dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
  },
})
