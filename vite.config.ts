import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { mouvementsPrecalcules } from './scripts/mouvements.ts'

// Sur GitHub Pages, le site est servi sous /<nom-du-dépôt>/ : le workflow
// de déploiement fournit ce chemin via BASE_PATH.
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    mouvementsPrecalcules(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Carnet Krav — progression Krav Maga',
        short_name: 'Carnet Krav',
        description:
          'Programmes des fédérations, techniques en 3D, glossaire et suivi de progression en Krav Maga.',
        lang: 'fr',
        theme_color: '#11151c',
        background_color: '#11151c',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json,glb}'],
        // les mouvements préparés sont lus avec leur version (`?v=`)
        ignoreURLParametersMatching: [/^v$/],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
  worker: { format: 'es' },
  define: { __VERSION_MOUVEMENTS__: JSON.stringify(Date.now().toString(36)) },
  build: { chunkSizeWarningLimit: 1600 },
})
