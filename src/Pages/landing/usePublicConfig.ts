import { useEffect, useState } from "react"
import api from "@/configs/axios"

/** Product numbers from GET /api/config/public (spec 0021 AC-7, AC-14). */
export type PublicConfig = { generationCost: number; dailyCredits: number; dailyStartLimit: number }

let cache: PublicConfig | null = null

const isConfig = (v: unknown): v is PublicConfig =>
  !!v &&
  typeof v === "object" &&
  ["generationCost", "dailyCredits", "dailyStartLimit"].every(k => typeof (v as Record<string, unknown>)[k] === "number")

/** `null` while loading or after a failure; callers then use the wording without numbers. */
export function usePublicConfig(): PublicConfig | null {
  const [config, setConfig] = useState<PublicConfig | null>(cache)
  useEffect(() => {
    if (cache) return
    let live = true
    api
      .get("/api/config/public", { timeout: 10_000 })
      .then(({ data }) => {
        if (!isConfig(data)) return
        cache = data
        if (live) setConfig(data)
      })
      .catch(() => {
        // Numbers unavailable: the page shows the wording without numbers (AC-7).
      })
    return () => {
      live = false
    }
  }, [])
  return config
}
