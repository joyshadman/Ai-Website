/*
 * Crash reporting (spec 0036). Off unless VITE_SENTRY_DSN is set at build time. The Sentry SDK loads after
 * the page has loaded, so it never slows the first paint (spec 0021 AC-11); errors before then are queued.
 * No personal data: no IPs, cookies, headers, request bodies, or user email; only an opaque user id.
 */
type Sentry = typeof import("@sentry/react")

const DSN = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim()
let sentry: Sentry | null = null
let pendingUser: string | null = null
const queue: { error: unknown; context?: Record<string, unknown> }[] = []

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g
const scrub = (value: unknown) => (typeof value === "string" ? value.replace(EMAIL, "[email]") : value)

async function start() {
  if (!DSN || sentry) return
  const s = await import("@sentry/react")
  s.init({
    dsn: DSN,
    environment: import.meta.env.MODE,
    // Sentry 11: collect no personal data at the source (beforeSend below is a second layer).
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    tracesSampleRate: 0,
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies
        delete event.request.headers
        delete event.request.data
      }
      if (event.user) event.user = event.user.id ? { id: event.user.id } : {}
      if (event.message) event.message = scrub(event.message) as string
      for (const ex of event.exception?.values ?? []) ex.value = scrub(ex.value) as string
      return event
    },
  })
  sentry = s
  if (pendingUser) s.setUser({ id: pendingUser })
  for (const item of queue.splice(0)) s.captureException(item.error, item.context ? { extra: item.context } : undefined)
}

/** Starts crash reporting once the page has loaded. Safe to call without a DSN (does nothing). */
export function initMonitoring() {
  if (!DSN) return
  const go = () => void start().catch(() => { /* reporting must never break the app */ })
  if (document.readyState === "complete") setTimeout(go, 0)
  else window.addEventListener("load", () => setTimeout(go, 0), { once: true })
  window.addEventListener("error", e => reportError(e.error ?? e.message))
  window.addEventListener("unhandledrejection", e => reportError(e.reason))
}

/** Reports an error (queued until Sentry has loaded). */
export function reportError(error: unknown, context?: Record<string, unknown>) {
  if (!DSN) return
  if (sentry) sentry.captureException(error, context ? { extra: context } : undefined)
  else if (queue.length < 20) queue.push({ error, ...(context ? { context } : {}) })
}

/** Tags reports with the signed in user's opaque id only (never email or name). */
export function setMonitoringUser(id: string | null) {
  pendingUser = id
  if (sentry) sentry.setUser(id ? { id } : null)
}
