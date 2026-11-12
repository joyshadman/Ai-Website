/**
 * A thumbnail copy of a site's HTML (specs 0023, 0024). Generated sites style themselves with the
 * Tailwind browser script, so that one script is kept; every other script, frame, embed, and inline
 * event handler is removed. Render it in an iframe with sandbox="allow-scripts" and no
 * allow-same-origin: an opaque origin that can't reach the app's cookies or page.
 * Rendering only: never save this output.
 */
const STYLE_SCRIPTS = /^https:\/\/(cdn\.jsdelivr\.net\/npm\/@tailwindcss\/browser@|cdn\.tailwindcss\.com)/
const cache = new Map<string, string>()

export function thumbnailHtml(code: string): string {
  const hit = cache.get(code)
  if (hit !== undefined) return hit
  const doc = new DOMParser().parseFromString(code, "text/html")
  doc.querySelectorAll("script").forEach(el => {
    if (!STYLE_SCRIPTS.test(el.getAttribute("src") ?? "")) el.remove()
  })
  doc.querySelectorAll("noscript, iframe, frame, object, embed, video, audio").forEach(el => el.remove())
  doc.querySelectorAll("*").forEach(el => {
    for (const attr of [...el.attributes]) if (/^on/i.test(attr.name)) el.removeAttribute(attr.name)
  })
  const html = "<!doctype html>" + doc.documentElement.outerHTML
  if (cache.size > 100) cache.clear()
  cache.set(code, html)
  return html
}
