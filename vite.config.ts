import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// base muss dem Repo-Namen entsprechen, damit GitHub Pages die Assets findet
export default defineConfig({
  base: '/meraq-auto-ai/',
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Anmeldung und Austausch übernimmt src/lib/appUpdate.ts
      injectRegister: false,
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'MERAQ AUTO AI',
        short_name: 'MERAQ',
        description: 'Dein intelligenter Begleiter für alle Fahrzeuge. Mehr Leben. Weniger Stress.',
        lang: 'de',
        start_url: '/meraq-auto-ai/',
        scope: '/meraq-auto-ai/',
        // Vollbild wie eine native App. Android blendet damit die Statusleiste
        // wirklich aus; iOS lässt sie systembedingt stehen, legt sie aber über
        // den App-Hintergrund (black-translucent in index.html). `standalone`
        // bleibt als Rückfall für Browser ohne Vollbild-Modus.
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'portrait',
        background_color: '#05070D',
        theme_color: '#05070D',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webp,woff2}'],
        // Ohne eigene Angabe fehlt clientsClaim, sobald injectRegister aus ist
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: '/meraq-auto-ai/index.html',
        runtimeCaching: [
          {
            // KI-Aufrufe niemals aus dem Cache beantworten
            urlPattern: /^https:\/\/api\.anthropic\.com\/.*/i,
            handler: 'NetworkOnly',
          },
          {
            // Typliste des KBA: nicht vorab laden (1,2 MB), einmal Nachgeschlagenes aber offline behalten
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/kba/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'kba-typliste' },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
})
