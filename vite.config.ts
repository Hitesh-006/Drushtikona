import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { isSecretKey } from './src/lib/env.ts'
import { headersFile, headersFor, supabaseOrigin } from './src/lib/securityHeaders.ts'

/** Writes dist/_headers for the host and applies the same headers in `vite preview`. */
function securityHeaders(supabaseUrl: string | undefined): Plugin {
  return {
    name: 'drushtikona-security-headers',
    generateBundle() {
      if (!supabaseOrigin(supabaseUrl)) {
        this.warn('VITE_SUPABASE_URL is not set: the security policy will not allow the database.')
      }
      this.emitFile({ type: 'asset', fileName: '_headers', source: headersFile(supabaseUrl) })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        for (const [name, value] of Object.entries(headersFor(req.url ?? '/', supabaseUrl))) res.setHeader(name, value)
        next()
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Stop before a secret key can be bundled into browser code.
  const env = loadEnv(mode, import.meta.dirname, 'VITE_')
  if (Object.values(env).some(isSecretKey)) {
    throw new Error('A Supabase secret/service-role key is set in a VITE_ variable. Remove it.')
  }

  return {
    plugins: [react(), tailwindcss(), securityHeaders(env.VITE_SUPABASE_URL)],
    // Shown on the status page, so people can tell which release they are using.
    define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
    build: {
      rolldownOptions: {
        output: {
          // Libraries change rarely, so browsers can keep them cached between releases.
          codeSplitting: {
            groups: [
              { name: 'supabase', test: /node_modules[\\/]@supabase/ },
              { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            ],
          },
        },
      },
    },
    resolve: {
      alias: { '@': path.resolve(import.meta.dirname, './src') },
    },
  }
})
