import { MAIN_ID } from "./useRouteFocus"

/** "Skip to content" (spec 0020): the first focusable element on every page, shown only on focus. */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_ID}`}
      onClick={event => {
        // Move focus without changing the URL hash, so route scroll handling isn't triggered.
        event.preventDefault()
        document.getElementById(MAIN_ID)?.focus()
      }}
      className="fixed top-3 left-3 z-[70] -translate-y-[calc(100%+3rem)] rounded-md bg-accent px-4 py-2 text-small font-medium text-on-accent shadow-none focus-visible:shadow-lg transition-transform duration-fast ease-standard focus-visible:translate-y-0 focus-visible:focus-ring"
    >
      Skip to content
    </a>
  )
}
