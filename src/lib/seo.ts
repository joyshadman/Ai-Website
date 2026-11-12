import seo from "@/seo/pages.json"

/*
 * Page title, description, and robots on client navigation (spec 0037). The build writes the same tags into
 * each public page's HTML for crawlers (vite.config.js); this keeps them right as you move around the app.
 */
const DEFAULT = seo.pages.find(p => p.path === "/")!

function setMeta(name: string, content: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (content === null) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement("meta")
    el.name = name
    document.head.appendChild(el)
  }
  el.content = content
}

export function applyPageMeta(pathname: string) {
  const page = seo.pages.find(p => p.path === pathname)
  const isPrivate = seo.privatePrefixes.some(prefix => pathname === prefix || pathname.startsWith(prefix + "/"))
  document.title = page?.title ?? (isPrivate ? seo.siteName : DEFAULT.title)
  setMeta("description", page?.description ?? DEFAULT.description)
  // Private pages are never indexed (robots.txt also disallows them).
  setMeta("robots", isPrivate ? "noindex, nofollow" : null)
}
