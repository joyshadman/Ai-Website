# Ai-Website (frontend)

## Overview

The React 19 single page app for Apexium AI: landing prompt, project dashboard, AI chat builder, drag and drop visual editor, community gallery, pricing, auth, and settings. It deploys to Vercel, which serves `index.html` for every route and rewrites `/api/*` to the Render API.

## Key files

| File | Owns |
|---|---|
| `src/App.tsx` | Routes and `ProtectedRoute`. It delegates the page shell to `AppShell` |
| `src/components/shell/AppShell.tsx` | The single route shell, `BARE_ROUTES`, skip link, `<main>`, error boundaries, focus and scroll, and page meta |
| `src/components/shell/nav.ts` | Shared nav links and credits hook for Navbar, Footer, and MobileMenu |
| `src/provider.tsx` | `AuthUIProvider` wrapping only AuthPage, Settings, and AccountButton, with `credentials={false}` |
| `src/lib/auth-client.ts` | Better Auth client with the email OTP plugin |
| `src/config/env.ts` | `getApiBaseUrl()` and `getAppOrigin()` |
| `src/configs/axios.ts` | Shared axios instance (`withCredentials: true`) |
| `src/components/ui/button.tsx` | The shared button (6 variants, 4 sizes) |
| `src/styles/tokens.css` | The one place design tokens live. Light is `:root`, dark is `.dark` |
| `src/lib/theme.ts` | Theme store and light mode flag; its rules must match the inline script in `index.html` |
| `src/lib/seo.ts` and `src/seo/pages.json` | Runtime titles and meta, plus build time static pages, robots.txt, and sitemap |
| `src/lib/siteFrame.ts` | Opaque origin iframe sandbox, storage shim, and streaming preview receiver |
| `src/lib/publish.ts` | The one publish and unpublish action used by Builder and EditorPage |
| `src/lib/monitoring.ts` | Sentry wrapper, off without `VITE_SENTRY_DSN` |
| `src/Pages/Builder.tsx` | AI chat workspace at `/project/:projectId` |
| `src/Pages/SiteView.tsx` | The page at `/preview/:projectId` that shows a generated site |
| `src/lib/previewLinks.ts` | Link guard added to preview frames. It must stay self contained, because it is serialized with `toString()` |
| `src/Pages/EditorPage.tsx` | Visual editor entry point, with auto save three seconds after the last change |
| `src/Pages/editor/` | Editor panels and tree, history, render, style, and frame helpers. See its nested `AGENTS.md` |
| `src/Pages/auth/AuthPage.tsx` | Split screen sign in on design tokens, with no better-auth-ui overrides |
| `vite.config.js` | `@` alias, dev proxies, per page HTML, and mirrored production security headers |
| `vercel.json` | Production rewrites, including `/media/:path*` to the API |

## Commands

```bash
npm run dev         # Vite on :5174, needs the API on :5000
npm run typecheck   # tsc --noEmit
npm run build       # tsc && vite build
npm run build:ci    # BUDGET_STRICT=1, an exceeded gzip budget fails the build
npm run preview     # serve dist with the same security headers as dev
npm run lint        # eslint
```

## Conventions

- Node 20 or newer is needed. The frontend expects the API on `:5000` in dev.
- API calls go to a relative `/api/...` path by default (`getApiBaseUrl()` returns `""`). A `VITE_API_BASE_URL` equal to `VITE_PRODUCTION_API` or the default Render URL is treated as unset. Vite's proxy in dev and Vercel's rewrite in production keep auth cookies first party.
- Design tokens live in `src/styles/tokens.css`. Light is the `:root` default and `.dark` overrides it. Fonts are Geist. There is no `#030303` background.
- `/community` is the real route. `/comunity` only redirects to it with the query and hash kept.
- Raw Tailwind palette colors in class strings are lint errors under `src/components/ui`, `src/dev`, and `src/styles`, and warnings elsewhere.
- Every route except Home loads through `lazyPage`, which wraps it in `MotionConfig reducedMotion="user"`.
- Generated sites run in an opaque origin iframe. Do not add `allow-same-origin` outside the editor canvas.
- Client and build SEO metadata both come from `src/seo/pages.json`. Private prefixes get `noindex` and a robots.txt disallow.
- `src/lib/links.ts`, `siteStyles.ts`, `animations.ts`, and `logo.ts` are copied by hand in `Ai-Website-API/lib/`. Change both copies together. The header comment in each file says what must match.

## Gotchas

- `main.tsx` clears a legacy `auth_session` key from `localStorage` on every load. The session lives in Better Auth cookies only.
- Auth and Settings use the shared design tokens. `AuthUI` wraps only those pages and AccountButton, to keep better-auth-ui off the landing bundle.
- The dev server is locked to port 5174 (`strictPort`), because Google OAuth only allows the callback on that port.
- Uploaded files are served from `/media/*`. Vercel rewrites it to the Render API. In dev it always proxies to `:5000`, and `MEDIA_PROXY_TARGET` only points it straight at the bucket.
- `/preview/:projectId` is public when published. Drafts are visible only to the signed in owner.
- Key frontend env vars are `VITE_API_BASE_URL`, `VITE_PRODUCTION_API`, `VITE_PRODUCTION_FRONTEND`, `VITE_ENABLE_LIGHT_THEME`, `VITE_SENTRY_DSN`, `VITE_SITE_URL`, `MEDIA_PROXY_TARGET`, and `BUDGET_STRICT`. The no dot `env` file is gitignored alongside `.env`.
- The landing hero is prerendered in `index.html`. Keep its copy in step with `src/Pages/landing/copy.ts`.
- The editor saves automatically three seconds after the last change. A failed save waits for Retry.

## Context files

- [src/Pages/editor/AGENTS.md](src/Pages/editor/AGENTS.md): editor tree rules, history merge, style patches, frame syncing, and media limits

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
