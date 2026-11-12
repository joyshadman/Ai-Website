import { Suspense, useEffect } from "react"
import { matchPath, Outlet, useLocation } from "react-router-dom"
import Navbar from "@/components/Navbar"
import Footer from "@/components/Footer"
import { SkipLink } from "./SkipLink"
import { ErrorBoundary } from "./ErrorBoundary"
import { MAIN_ID, useRouteFocus } from "./useRouteFocus"
import { useRouteScroll } from "./useRouteScroll"
import { applyPageMeta } from "@/lib/seo"

/*
 * The one app shell (spec 0020). Every route renders through it. It owns the skip link, the single
 * <main>, route transitions, and focus and scroll handling. `site` routes get the navbar, footer, and
 * the enter transition; `bare` routes (workspaces with their own header) get neither.
 */
const BARE_ROUTES = ["/project/:projectId", "/editor/:projectId", "/preview/:projectId", "/dev/*"]

export function isBareRoute(pathname: string) {
  return BARE_ROUTES.some(pattern => matchPath(pattern, pathname))
}

// The first page paints at once (no route fade), so it doesn't delay the first paint (spec 0021 AC-11).
let firstEntryKey: string | null = null

/** Holds the page's space while a lazy route loads, so the footer doesn't jump up. */
function RouteFallback() {
  return <div role="status" aria-busy="true" aria-label="Loading page" className="min-h-screen" />
}

export default function AppShell() {
  const location = useLocation()
  if (firstEntryKey === null) firstEntryKey = location.key
  const isFirstPage = location.key === firstEntryKey

  useRouteScroll()
  useRouteFocus()
  useEffect(() => applyPageMeta(location.pathname), [location.pathname]) // spec 0037
  const bare = isBareRoute(location.pathname)

  return (
    <>
      <SkipLink />
      {!bare && <Navbar />}
      <main id={MAIN_ID} tabIndex={-1} className="outline-none">
        {bare ? (
          <ErrorBoundary variant="route" resetKey={location.pathname}><Suspense fallback={<RouteFallback />}><Outlet /></Suspense></ErrorBoundary>
        ) : (
          // Enter only, keyed on the pathname: a route change never waits on an exit animation.
          // CSS, not framer-motion, so the shell adds nothing to the first download (spec 0021 AC-11).
          // Under reduced motion it only fades (index.css).
          <div key={location.pathname} className={isFirstPage ? undefined : "ax-route-enter"}>
            <ErrorBoundary variant="route" resetKey={location.pathname}><Suspense fallback={<RouteFallback />}><Outlet /></Suspense></ErrorBoundary>
          </div>
        )}
      </main>
      {!bare && <Footer />}
    </>
  )
}
