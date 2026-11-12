import { lazy, type ComponentType } from "react"

/**
 * Lazy route page with framer-motion's reduced motion setting (spec 0019) applied inside its own chunk.
 * framer-motion then loads with the pages that animate, never on the landing page's first download
 * (spec 0021 AC-11). Pages without framer still get it loaded alongside; it is shared and cached.
 */
export function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  return lazy(async () => {
    const [page, { MotionConfig }] = await Promise.all([load(), import("framer-motion")])
    const Page = page.default
    return {
      default: function MotionPage() {
        return (
          <MotionConfig reducedMotion="user">
            <Page />
          </MotionConfig>
        )
      },
    }
  })
}
