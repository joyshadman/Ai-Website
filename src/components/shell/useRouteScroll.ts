import { useEffect, useLayoutEffect, useRef } from "react"
import { useLocation, useNavigationType } from "react-router-dom"

/*
 * Route scroll handling (spec 0020). The browser's own restoration is off. A push or replace to a new
 * pathname lands at the top, or at the #hash target. Back and Forward (POP) restore the position saved
 * for that history entry, retrying for up to 1 second so late loading content can grow tall enough.
 * Positions live in memory and are mirrored to sessionStorage, so a reload keeps them too.
 */

const STORE_KEY = "ax-scroll-positions"
const RETRY_MS = 1000
const MAX_ENTRIES = 50

const positions = new Map<string, number>(readStore())

function readStore(): [string, number][] {
  try {
    const raw = sessionStorage.getItem(STORE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as [string, number][]) : []
  } catch {
    return []
  }
}

function writeStore() {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify([...positions].slice(-MAX_ENTRIES)))
  } catch {
    // Storage blocked or full: in memory positions still work for this tab.
  }
}

function scrollToY(top: number) {
  window.scrollTo({ top, left: 0, behavior: "instant" })
}

/** Runs `attempt` every frame until it returns true, the time runs out, or the user takes over. */
function retryUntil(attempt: () => boolean): () => void {
  if (attempt()) return () => {}
  const started = performance.now()
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener("wheel", stop)
    window.removeEventListener("touchstart", stop)
    window.removeEventListener("keydown", stop)
  }
  const tick = () => {
    if (attempt() || performance.now() - started > RETRY_MS) return stop()
    frame = requestAnimationFrame(tick)
  }
  window.addEventListener("wheel", stop, { passive: true })
  window.addEventListener("touchstart", stop, { passive: true })
  window.addEventListener("keydown", stop)
  frame = requestAnimationFrame(tick)
  return stop
}

export function useRouteScroll() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const keyRef = useRef(location.key)
  const pathnameRef = useRef<string | null>(null)

  // Take over from the browser while the app is mounted.
  useEffect(() => {
    if (!("scrollRestoration" in history)) return
    const previous = history.scrollRestoration
    history.scrollRestoration = "manual"
    return () => {
      history.scrollRestoration = previous
    }
  }, [])

  // Record the scroll position against whichever history entry is current.
  useEffect(() => {
    let timer = 0
    const onScroll = () => {
      positions.set(keyRef.current, window.scrollY)
      window.clearTimeout(timer)
      timer = window.setTimeout(writeStore, 150)
    }
    const onHide = () => writeStore()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("pagehide", onHide)
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("pagehide", onHide)
      window.clearTimeout(timer)
    }
  }, [])

  // Layout effect: runs before paint and before any scroll event for the new page, so the new
  // entry's key is current before the browser clamps or we move the scroll position.
  useLayoutEffect(() => {
    keyRef.current = location.key
    const previousPathname = pathnameRef.current
    pathnameRef.current = location.pathname

    if (navigationType === "POP") {
      const saved = positions.get(location.key)
      if (saved === undefined) return
      return retryUntil(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight
        scrollToY(Math.min(saved, Math.max(max, 0)))
        return max >= saved
      })
    }

    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1))
      return retryUntil(() => {
        const target = document.getElementById(id)
        if (!target) return false
        target.scrollIntoView({ block: "start" })
        return true
      })
    }

    // A query string only change on the same page (a filter, a tab) keeps its place.
    if (previousPathname !== location.pathname) scrollToY(0)
  }, [location.key, location.pathname, location.hash, navigationType])
}
