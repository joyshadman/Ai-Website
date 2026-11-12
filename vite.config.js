import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import fs from 'fs'
import zlib from 'zlib'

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


// SEO (spec 0037): at build time, write one HTML file per public page with its own title, description,
// canonical link, and share card tags, plus its real heading and intro in #root, so crawlers and link
// previews see content without running JavaScript. Also writes robots.txt and sitemap.xml.
// Pages live in src/seo/pages.json (shared with the runtime meta in src/lib/seo.ts).
const SEO = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'src/seo/pages.json'), 'utf8'))
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function seoPages(siteUrl) {
  const site = siteUrl.replace(/\/$/, '')
  const head = (pg) => {
    const url = site + (pg.path === '/' ? '/' : pg.path)
    const image = site + pg.image
    return [
      `<meta name="description" content="${esc(pg.description)}" />`,
      `<link rel="canonical" href="${url}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="${esc(SEO.siteName)}" />`,
      `<meta property="og:title" content="${esc(pg.title)}" />`,
      `<meta property="og:description" content="${esc(pg.description)}" />`,
      `<meta property="og:url" content="${url}" />`,
      `<meta property="og:image" content="${image}" />`,
      `<meta property="og:image:width" content="1200" />`,
      `<meta property="og:image:height" content="630" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${esc(pg.title)}" />`,
      `<meta name="twitter:description" content="${esc(pg.description)}" />`,
      `<meta name="twitter:image" content="${image}" />`,
    ].join('\n    ')
  }
  const body = (pg) =>
    `<main id="main" tabindex="-1" class="outline-none"><div><div class="bg-bg px-4 pb-24 pt-[calc(var(--header-height)+48px)] text-text sm:px-6"><div class="mx-auto max-w-6xl">` +
    `<h1 class="text-h1 font-semibold">${esc(pg.heading)}</h1><p class="mt-2 max-w-2xl text-body text-text-muted">${esc(pg.intro)}</p>` +
    `</div></div></div></main>`
  return {
    name: 'apexium-seo-pages',
    apply: 'build',
    closeBundle() {
      const dist = path.resolve(__dirname, 'dist')
      const base = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
      for (const pg of SEO.pages) {
        let html = base.replace(/<title>[^<]*<\/title>/, `<title>${esc(pg.title)}</title>\n    ${head(pg)}`)
        // The landing page keeps its inline prerender (spec 0021); other pages get their heading and intro as real HTML.
        if (pg.path !== '/') html = html.replace('<div id="root"></div>', `<div id="root">${body(pg)}</div>`)
        if (pg.path === '/') { fs.writeFileSync(path.join(dist, 'index.html'), html); continue }
        // Both forms: `price.html` (served at /price by Vercel's cleanUrls and by vite preview) and `price/index.html`.
        const name = pg.path.slice(1)
        fs.writeFileSync(path.join(dist, `${name}.html`), html)
        fs.mkdirSync(path.join(dist, name), { recursive: true })
        fs.writeFileSync(path.join(dist, name, 'index.html'), html)
      }
      const disallow = SEO.privatePrefixes.map((p) => `Disallow: ${p}`).join('\n')
      fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n${disallow}\n\nSitemap: ${site}/sitemap.xml\n`)
      const urls = SEO.pages.map((pg) => `  <url><loc>${site}${pg.path === '/' ? '/' : pg.path}</loc></url>`).join('\n')
      fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`)
    },
  }
}

// Speed budget (spec 0039): gzipped size limits, checked on every build. Over a limit, the build warns;
// with BUDGET_STRICT=1 (for CI) it fails. Raise a limit only on purpose, and say why in the spec.
const BUDGET_KB = { entry: 100, critical: 150, chunk: 160 }
function speedBudget() {
  return {
    name: 'apexium-speed-budget',
    apply: 'build',
    generateBundle(_options, bundle) {
      const gz = (code) => zlib.gzipSync(code).length / 1024
      const chunks = Object.values(bundle).filter((c) => c.type === 'chunk')
      const byName = Object.fromEntries(chunks.map((c) => [c.fileName, c]))
      const entry = chunks.find((c) => c.isEntry)
      const problems = []
      // The landing page's first download: the entry plus everything it imports statically.
      const seen = new Set()
      const walk = (c) => { if (!c || seen.has(c.fileName)) return; seen.add(c.fileName); c.imports.forEach((f) => walk(byName[f])) }
      walk(entry)
      const critical = [...seen].reduce((sum, f) => sum + gz(byName[f].code), 0)
      const entryKb = entry ? gz(entry.code) : 0
      if (entryKb > BUDGET_KB.entry) problems.push(`entry ${entry.fileName} is ${entryKb.toFixed(0)} KB gzip (budget ${BUDGET_KB.entry})`)
      if (critical > BUDGET_KB.critical) problems.push(`first download is ${critical.toFixed(0)} KB gzip across ${seen.size} files (budget ${BUDGET_KB.critical})`)
      for (const c of chunks) {
        const kb = gz(c.code)
        if (!c.isEntry && kb > BUDGET_KB.chunk) problems.push(`${c.fileName} is ${kb.toFixed(0)} KB gzip (budget ${BUDGET_KB.chunk})`)
      }
      const summary = `speed budget: entry ${entryKb.toFixed(0)}/${BUDGET_KB.entry} KB, first download ${critical.toFixed(0)}/${BUDGET_KB.critical} KB gzip`
      if (problems.length === 0) { this.info ? this.info(summary) : console.log(summary); return }
      const message = `Speed budget exceeded (spec 0039):\n  - ${problems.join('\n  - ')}`
      if (process.env.BUDGET_STRICT === '1') this.error(message)
      else this.warn(message)
    },
  }
}

// Landing LCP (spec 0021 AC-11): Chrome holds a text LCP entry until its web font has loaded, so the
// hero headline only counts as LCP if Geist arrives early. Preload the hashed body font file on every page.
function preloadBodyFont() {
  return {
    name: 'apexium-preload-body-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const file = Object.keys(ctx.bundle || {}).find((f) => /geist-latin-wght-normal-[^/]*\.woff2$/.test(f))
        if (!file) return []
        return [{ tag: 'link', attrs: { rel: 'preload', href: `/${file}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head-prepend' }]
      },
    },
  }
}

// Security headers (spec 0032), mirrored from vercel.json so dev and preview behave like production.
// No HSTS here: these servers run on plain http. Keep this list in step with vercel.json.
const SECURITY_HEADERS = {
  'Content-Security-Policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https:; upgrade-insecure-requests",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), preloadBodyFont(), seoPages(env.VITE_SITE_URL || SEO.defaultSiteUrl), speedBudget()],
    // The speed budget above replaces Vite's raw size warning (spec 0039).
    build: { chunkSizeWarningLimit: 1000 },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      // Google OAuth only allows http://localhost:5174/api/auth/callback/google, so never drift to another port.
      port: 5174,
      strictPort: true,
      headers: SECURITY_HEADERS,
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
    preview: { headers: SECURITY_HEADERS },
  }
})
