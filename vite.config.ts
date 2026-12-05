import { copyFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

const STATIONS_DB_SOURCE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'src/server/data/stations.sqlite',
)

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  server: {
    allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.app', '.ngrok.io'],
  },
  plugins: [
    devtools(),
    nitro({
      preset: process.env.NITRO_PRESET || (process.env.NETLIFY ? 'netlify' : 'node-server'),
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
  ],
})

export default config
