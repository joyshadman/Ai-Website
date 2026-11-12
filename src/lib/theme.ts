import { useSyncExternalStore } from "react"

/*
 * Theme (spec 0019). The inline script in index.html applies the theme before first paint using the
 * same rules as this module; keep the two in step.
 *   preference: what the visitor chose (stored on this device), "system" when nothing is stored.
 *   applied:    "light" only when light mode is enabled AND (preference is light, or system prefers light).
 * Light mode stays behind a flag until every page is rebuilt (feature 26): on in development, or when
 * VITE_ENABLE_LIGHT_THEME is "true".
 */
export type ThemePreference = "system" | "dark" | "light"
export type AppliedTheme = "dark" | "light"

export const THEME_STORAGE_KEY = "apexium-theme"
export const LIGHT_THEME_ENABLED =
  import.meta.env.MODE === "development" || import.meta.env.VITE_ENABLE_LIGHT_THEME === "true"

const THEME_COLOR = { dark: "#0B0B12", light: "#FFFFFF" } as const
const query = () => window.matchMedia("(prefers-color-scheme: light)")

function readPreference(): ThemePreference {
  if (!LIGHT_THEME_ENABLED) return "dark"
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY)
    return v === "dark" || v === "light" || v === "system" ? v : "system"
  } catch {
    return "system"
  }
}

function resolve(pref: ThemePreference): AppliedTheme {
  if (!LIGHT_THEME_ENABLED) return "dark"
  if (pref === "system") return query().matches ? "light" : "dark"
  return pref
}

function apply(theme: AppliedTheme) {
  const root = document.documentElement
  root.classList.toggle("dark", theme === "dark")
  root.style.colorScheme = theme
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
    m.setAttribute("content", THEME_COLOR[theme])
    m.removeAttribute("media")
  })
}

let preference: ThemePreference = typeof window === "undefined" ? "dark" : readPreference()
let snapshot = { preference, applied: typeof window === "undefined" ? ("dark" as AppliedTheme) : resolve(preference) }
const listeners = new Set<() => void>()
// Sync color-scheme and the browser bar color with what the inline script applied.
if (typeof window !== "undefined") apply(snapshot.applied)

function update() {
  snapshot = { preference, applied: resolve(preference) }
  apply(snapshot.applied)
  listeners.forEach(l => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const mq = query()
  const onSystemChange = () => { if (preference === "system") update() }
  mq.addEventListener("change", onSystemChange)
  return () => {
    listeners.delete(listener)
    mq.removeEventListener("change", onSystemChange)
  }
}

export function setThemePreference(next: ThemePreference) {
  if (!LIGHT_THEME_ENABLED) return
  preference = next
  try { localStorage.setItem(THEME_STORAGE_KEY, next) } catch { /* private mode: keep it for this visit */ }
  update()
}

export function useTheme() {
  const s = useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
  return { preference: s.preference, applied: s.applied, setPreference: setThemePreference, enabled: LIGHT_THEME_ENABLED }
}
