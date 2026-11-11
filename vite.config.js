import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// Uploaded media (spec 0006): `/media/<key>` goes to the API, which redirects to the bucket (same as
// Vercel's rewrite in production). Set MEDIA_PROXY_TARGET (`<AWS_ENDPOINT_URL_S3>/<bucket>`) to skip the API.
function mediaProxy(target) {
  if (!target) return { '/media': { target: 'http://localhost:5000', changeOrigin: false } }
  const url = new URL(target)
  const base = url.pathname.replace(/\/$/, '')
  return {
    '/media': {
      target: url.origin,
      changeOrigin: true,
      rewrite: (p) => base + p.replace(/^\/media/, ''),
      // Same header as vercel.json: uploads are never sniffed into another type (spec 0009 AC-8).
      configure: (proxy) => proxy.on('proxyRes', (res) => { res.headers['x-content-type-options'] = 'nosniff' }),
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      // Google OAuth only allows http://localhost:5174/api/auth/callback/google, so never drift to another port.
      port: 5174,
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: false,
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq, req) => {
              const host = req.headers.host
              if (host) {
                proxyReq.setHeader('x-forwarded-host', host)
                proxyReq.setHeader('x-forwarded-proto', 'http')
              }
            })
          },
        },
        ...mediaProxy(env.MEDIA_PROXY_TARGET),
      },
    },
  }
})
