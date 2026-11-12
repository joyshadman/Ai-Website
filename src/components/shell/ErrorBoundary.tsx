import { Component, type ErrorInfo, type ReactNode } from "react"
import { RefreshCw, TriangleAlert } from "lucide-react"
import { reportError } from "@/lib/monitoring"

/*
 * Error boundaries (spec 0028). React only offers a class API for catching render errors.
 * `variant="route"` sits inside the shell around the routed page; `variant="app"` wraps the whole app.
 * `resetKey` clears the error, so navigating to another route recovers.
 */

const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i

type Props = { children: ReactNode; variant: "route" | "app"; resetKey?: string }
type State = { error: Error | null }

// Plain anchors and buttons, not router links: the app may be in a broken state.
const btn = "inline-flex h-10 items-center justify-center gap-2 rounded-md px-5 text-body font-medium outline-none focus-visible:focus-ring"

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack)
    // Stale chunks after a deploy aren't bugs; everything else is reported (spec 0036).
    if (!CHUNK_ERROR.test(error.message)) reportError(error, { boundary: this.props.variant, componentStack: info.componentStack ?? "" })
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    const stale = CHUNK_ERROR.test(error.message)
    const title = stale ? "A new version of Apexium is available." : "Something went wrong on this page."
    const line = stale ? "Reload to get it. Your saved work is safe." : "Reload to try again. If it keeps happening, go back home."

    return (
      <div
        role="alert"
        className={
          this.props.variant === "app"
            ? "flex min-h-dvh items-center justify-center bg-bg px-6 text-text"
            : "flex min-h-[70vh] items-center justify-center bg-bg px-6 pb-16 pt-[calc(var(--header-height)+48px)] text-text"
        }
      >
        <div className="flex max-w-md flex-col items-center text-center">
          <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-warning-subtle text-warning">
            {stale ? <RefreshCw className="size-6" /> : <TriangleAlert className="size-6" />}
          </span>
          <h1 className="mt-6 text-h3 font-semibold">{title}</h1>
          <p className="mt-2 text-body text-text-muted">{line}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => window.location.reload()} className={`${btn} bg-accent text-on-accent hover:bg-accent-hover`}>
              Reload
            </button>
            {!stale && (
              <a href="/" className={`${btn} border border-border-strong text-text hover:bg-raised`}>
                Go home
              </a>
            )}
          </div>
          {!stale && (
            <details className="mt-8 w-full rounded-md border border-border bg-surface p-4 text-left">
              <summary className="cursor-pointer text-small text-text-muted">Technical details</summary>
              <p className="mt-2 break-words font-mono text-caption text-text">{error.message || String(error)}</p>
            </details>
          )}
        </div>
      </div>
    )
  }
}
