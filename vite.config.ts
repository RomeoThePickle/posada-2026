import { existsSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Solo en `npm run dev`: sirve las funciones de /api igual que Vercel, para
 * poder probar /admin y /revelacion localmente. En producción no existe.
 */
function devApi(): Plugin {
  return {
    name: 'posada-dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = /^\/api\/([a-z-]+)\/?$/.exec(new URL(req.url ?? '/', 'http://localhost').pathname)
        const file = match && path.resolve(__dirname, 'api', `${match[1]}.ts`)
        if (!file || !existsSync(file)) return next()
        try {
          const mod = await server.ssrLoadModule(file)
          await mod.default(req, res)
        } catch (error) {
          server.ssrFixStacktrace(error as Error)
          console.error(error)
          res.statusCode = 500
          res.end('Error en la función local')
        }
      })
    },
  }
}

/** og:image necesita una URL absoluta para que WhatsApp muestre la vista previa. */
function siteUrl(): Plugin {
  const url =
    process.env.SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
  return {
    name: 'posada-site-url',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replaceAll('__SITE_URL__', url.replace(/\/$/, '')),
    },
  }
}

export default defineConfig(({ command, mode }) => {
  if (command === 'serve') {
    // Variables sin prefijo VITE_ (service role, password) solo para devApi.
    // Nunca llegan al navegador: Vite solo expone import.meta.env.VITE_*.
    for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), ''))) {
      process.env[key] ??= value
    }
  }

  return {
    plugins: [react(), tailwindcss(), devApi(), siteUrl()],
    resolve: {
      alias: { '@': path.resolve(__dirname, 'src') },
    },
  }
})
