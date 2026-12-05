import { copyFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const STATIONS_DB_SOURCE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'src/server/data/stations.sqlite',
)
const NITRO_PRESET = process.env.NITRO_PRESET || (process.env.NETLIFY ? 'netlify' : 'node-server')
const PWA_OUT_DIR = NITRO_PRESET === 'netlify' ? 'dist' : '.output/public'

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  server: {
    allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.app', '.ngrok.io'],
  },
  plugins: [
    devtools(),
    nitro({
      preset: NITRO_PRESET,
      hooks: {
        async compiled(nitroInstance) {
          const targetDir = path.join(nitroInstance.options.output.serverDir, 'data')
          await mkdir(targetDir, { recursive: true })
          await copyFile(STATIONS_DB_SOURCE, path.join(targetDir, 'stations.sqlite'))
        },
      },
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
    VitePWA({
      outDir: PWA_OUT_DIR,
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: false,
      devOptions: {
        enabled: false,
      },
      workbox: {
        globPatterns: ['**/*.{js,css,ico,png,svg,webmanifest,woff2}'],
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin &&
              (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_serverFn/')),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ request, sameOrigin }) => sameOrigin && request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'antenna-pages',
              networkTimeoutSeconds: 5,
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24,
              },
            },
          },
        ],
      },
    }),
  ],
})

export default config
