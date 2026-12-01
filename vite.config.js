import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createPayuMiddleware } from './server/payuMiddleware.js'

function payuApiPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    name: 'payu-api-middleware',
    configureServer(server) {
      server.middlewares.use(createPayuMiddleware(env))
    },
    configurePreviewServer(server) {
      server.middlewares.use(createPayuMiddleware(env))
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    payuApiPlugin(mode),
  ],
}))
