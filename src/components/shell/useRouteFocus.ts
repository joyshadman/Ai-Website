import { useEffect, useRef } from "react"
import { useLocation } from "react-router-dom"

export const MAIN_ID = "main"

/*
 * Route focus handling (spec 0020). After every pathname change except the first load, focus moves to
 * the new page's first h1, or to <main> when the page has none, so a screen reader announces where you
 * landed and Tab continues from the page, not from the old link. Focus that is already inside <main>
 * (a page autofocused an input) is left alone. preventScroll keeps the scroll handling in charge.
 */
export function useRouteFocus() {
  const { pathname } = useLocation()
  // Compare pathnames rather than flag the first render: StrictMode runs mount effects twice.
  const previousPathname = useRef(pathname)

  useEffect(() => {
    if (previousPathname.current === pathname) return
    previousPathname.current = pathname
    const frame = requestAnimationFrame(() => {
      const main = document.getElementById(MAIN_ID)
      if (!main) return
      const active = document.activeElement
      if (active && active !== main && active !== document.body && main.contains(active)) return
      const heading = main.querySelector<HTMLElement>("h1")
      if (heading && !heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1")
      ;(heading ?? main).focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [pathname])
}
