import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type FormEvent, type KeyboardEvent } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, Loader2, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { chips, creditHint, heroCopy, PROMPT_COUNTER_FROM, PROMPT_MAX, PROMPT_WARN_FROM } from "./copy"
import type { PublicConfig } from "./usePublicConfig"

export type PromptBoxHandle = { focus: () => void }

type Props = {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  busy: boolean
  error: string
  config: PublicConfig | null
  signedIn: boolean
}

const MAX_LINES = 5

/**
 * The hero prompt box (spec 0021 AC-2, 4 to 8): an auto growing textarea (up to 5 lines),
 * Enter submits and Shift+Enter adds a line, a 2000 character cap with a counter from 1800,
 * example chips, and one reserved line for the credit hint and the projects link.
 */
export const PromptBox = forwardRef<PromptBoxHandle, Props>(function PromptBox(
  { value, onChange, onSubmit, busy, error, config, signedIn },
  ref
) {
  const areaRef = useRef<HTMLTextAreaElement>(null)

  const focusAtEnd = () => {
    const el = areaRef.current
    if (!el) return
    el.focus({ preventScroll: true })
    el.setSelectionRange(el.value.length, el.value.length)
  }
  useImperativeHandle(ref, () => ({ focus: focusAtEnd }), [])

  // Grow with the content up to MAX_LINES, then scroll.
  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 24
    const padding = parseFloat(getComputedStyle(el).paddingTop) + parseFloat(getComputedStyle(el).paddingBottom)
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, lineHeight * MAX_LINES + padding)}px`
  }, [value])

  const empty = !value.trim()

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    if (empty || busy) return
    onSubmit()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    submit()
  }

  const showCounter = value.length >= PROMPT_COUNTER_FROM
  const hint = creditHint(config)

  return (
    <div className="w-full">
      <form
        onSubmit={submit}
        className={cn(
          "flex flex-col gap-3 rounded-xl border border-border bg-surface p-3 shadow-lg transition-colors duration-fast ease-standard sm:flex-row sm:items-end",
          "focus-within:border-accent-text focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-text"
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3 px-2 pt-2 sm:pb-2">
          <Sparkles aria-hidden="true" className="mt-1 size-5 shrink-0 text-accent-text" />
          <label htmlFor="landing-prompt" className="sr-only">
            {heroCopy.label}
          </label>
          <textarea
            id="landing-prompt"
            ref={areaRef}
            rows={1}
            value={value}
            maxLength={PROMPT_MAX}
            readOnly={busy}
            aria-describedby="landing-prompt-meta landing-prompt-error"
            onChange={e => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={heroCopy.placeholder}
            className="block w-full resize-none bg-transparent text-body leading-6 text-text outline-none placeholder:text-text-muted read-only:opacity-70"
          />
        </div>
        <Button type="submit" size="lg" disabled={empty && !busy} loading={false} aria-busy={busy || undefined} className="w-full sm:w-auto">
          {busy ? (
            <>
              <Loader2 aria-hidden="true" className="animate-spin" />
              {heroCopy.loading}
            </>
          ) : (
            <>
              {heroCopy.button}
              <ArrowRight aria-hidden="true" />
            </>
          )}
        </Button>
      </form>

      {/* Error line: an alert region whose space is always reserved (AC-4, no shift). */}
      <p id="landing-prompt-error" role="alert" className="mt-2 min-h-5 text-left text-small text-danger">
        {error}
      </p>

      <ul aria-label="Example prompts" className="mt-1 flex flex-wrap justify-center gap-2">
        {chips.map(chip => (
          <li key={chip.label}>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onChange(chip.prompt)
                requestAnimationFrame(focusAtEnd)
              }}
              className="inline-flex min-h-9 items-center rounded-full border border-border bg-surface px-3 text-small text-text-muted transition-colors duration-fast ease-standard hover:border-border-strong hover:text-text focus-visible:focus-ring disabled:opacity-50"
            >
              {chip.label}
            </button>
          </li>
        ))}
      </ul>

      {/* Reserved line: the credit hint, the projects link, and the counter (AC-5, 7, 8). */}
      <div id="landing-prompt-meta" className="mt-4 flex min-h-5 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-small text-text-muted">
        <span>{hint}</span>
        {signedIn && (
          <Link to="/project" className="rounded-sm font-medium text-accent-text underline-offset-4 hover:underline focus-visible:focus-ring">
            {heroCopy.projectsLink}
          </Link>
        )}
        <span aria-live="polite" className={cn("tabular-nums", value.length >= PROMPT_WARN_FROM && "text-warning")}>
          {showCounter ? `${value.length} / ${PROMPT_MAX}` : ""}
        </span>
      </div>
    </div>
  )
})
