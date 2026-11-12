/*
 * The signed out visitor's prompt, kept in this tab while they sign in (spec 0021 AC-3).
 * sessionStorage survives the same tab Google round trip and clears when the tab closes.
 * Every access is guarded: storage can be blocked or full.
 */
const KEY = "ax-pending-prompt"
const MAX_AGE_MS = 60 * 60 * 1000

type Stored = { prompt: string; savedAt: number }

/** Saves the prompt. Returns false when storage is unavailable (the caller then doesn't redirect). */
export function savePendingPrompt(prompt: string): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ prompt, savedAt: Date.now() } satisfies Stored))
    return sessionStorage.getItem(KEY) !== null
  } catch {
    return false
  }
}

export function clearPendingPrompt() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing to clear when storage is blocked.
  }
}

/**
 * Reads and removes the pending prompt in one step, so it can be acted on at most once.
 * `fresh` is false when it is 60 minutes old or older, or has a future savedAt.
 */
export function takePendingPrompt(): { prompt: string; fresh: boolean } | null {
  let raw: string | null = null
  try {
    raw = sessionStorage.getItem(KEY)
  } catch {
    return null
  }
  if (raw === null) return null
  clearPendingPrompt()
  try {
    const parsed = JSON.parse(raw) as Partial<Stored>
    if (typeof parsed.prompt !== "string" || !parsed.prompt.trim() || typeof parsed.savedAt !== "number") return null
    const age = Date.now() - parsed.savedAt
    return { prompt: parsed.prompt, fresh: age >= 0 && age < MAX_AGE_MS }
  } catch {
    return null
  }
}
