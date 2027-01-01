import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relative Pfade: Die App läuft unter jeder Adresse, auch in einem Unterordner von GitHub Pages.
  base: './',
  plugins: [
    react(),
    VitePWA({
      // Neue Versionen erst nach Bestätigung laden, damit keine Eingabe verloren geht.
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'My Hello Fresh App',
        short_name: 'My Hello Fresh App',
        description: 'Planen, einkaufen und kochen für die Familie',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f6f7f1',
        theme_color: '#1f5a3d',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
    }),
  ],
  test: { include: ['src/**/*.test.ts'] },
})
