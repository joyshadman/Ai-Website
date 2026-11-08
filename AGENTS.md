# Ai-Website (frontend)

## Overview

The React 19 single page app for Apexium AI: landing prompt, project dashboard, AI chat builder, drag and drop visual editor, community gallery, pricing, auth, and settings. It deploys to Vercel, which serves `index.html` for every route and rewrites `/api/*` to the Render API.

## Key files

| File | Owns |
|---|---|
| `src/App.tsx` | Routes, `ProtectedRoute`, and the regex that hides Navbar and Footer on builder, preview, and editor routes |
| `src/provider.tsx` | `AuthUIProvider` from better-auth-ui (Google only, `credentials={false}`) |
| `src/lib/auth-client.ts` | Better Auth client with the email OTP plugin |
| `src/config/env.ts` | `getApiBaseUrl()` and `getAppOrigin()` |
| `src/configs/axios.ts` | Shared axios instance (`withCredentials: true`) |
| `src/components/Btn.tsx` | The shared button (5 variants, 4 sizes) |
| `src/Pages/Builder.tsx` | AI chat workspace, also used for `/preview/:projectId` |
| `src/Pages/EditorPage.tsx` | Visual editor with @dnd-kit, history, auto save |
| `src/Pages/auth/AuthPage.tsx` | Split screen sign in, with its own inline CSS overrides for better-auth-ui |
| `vite.config.js` | `@` alias and the dev proxy from `/api` to `:5000` |
| `vercel.json` | Production rewrites |

## Commands

```bash
npm run dev         # Vite on :5174
npm run typecheck   # tsc --noEmit
npm run build       # tsc && vite build
npm run lint        # eslint
```

## Conventions

- API calls go to a relative `/api/...` path by default (`getApiBaseUrl()` returns `""`). Vite's proxy in dev and Vercel's rewrite in production keep auth cookies first party. Only set `VITE_API_BASE_URL` if you really need to skip that.
- The design system is dark only: `#030303` background, glass surfaces, purple accent, Figtree font. `context/ui-context.md` has the full reference.
- The community route path is spelled `/comunity` (one m). Links and the Navbar depend on that spelling.

## Gotchas

- `main.tsx` clears a legacy `auth_session` key from `localStorage` on every load. The session lives in Better Auth cookies only.
- The Auth and Settings pages break from the main style. The Auth page uses Syne and DM Sans fonts with inline styles, and the Settings page uses an indigo theme.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
