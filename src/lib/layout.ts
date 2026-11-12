import { useEffect, useLayoutEffect, useState, type RefObject } from "react"

/**
 * Sets --header-height on <html> while the calling layout is mounted (spec 0019), so toasts and other
 * overlays sit below that layout's header. Without a layout setting it, tokens.css falls back to the
 * floating navbar's height (98px, 90px under 768px). `null` leaves the fallback in place.
 */
export function useHeaderHeight(px: number | null) {
  useEffect(() => {
    if (px === null) return
    const root = document.documentElement
    const previous = root.style.getPropertyValue("--header-height")
    root.style.setProperty("--header-height", `${px}px`)
    return () => {
      if (previous) root.style.setProperty("--header-height", previous)
      else root.style.removeProperty("--header-height")
    }
  }, [px])
}

/**
 * The app shell's header (spec 0020): measures the bottom edge of a fixed header bar and keeps
 * --header-height in step with it as the bar or the window resizes.
 */
export function useMeasuredHeaderHeight(ref: RefObject<HTMLElement | null>) {
  const [px, setPx] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setPx(Math.round(el.getBoundingClientRect().bottom))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    window.addEventListener("resize", update)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", update)
    }
  }, [ref])
  useHeaderHeight(px)
}
