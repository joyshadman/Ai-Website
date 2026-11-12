import { useTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"
import { PRODUCT_SHOTS_READY } from "./assets"

type Props = {
  /** Base name under /landing/, e.g. "hero" → /landing/hero-dark.webp */
  name: string
  alt: string
  width: number
  height: number
  sizes: string
  /** Hero only: also an 800 px wide version, loaded eagerly at high priority. */
  priority?: boolean
  className?: string
}

/**
 * A real product capture in a frame (spec 0021 AC-10). One <img> whose src follows the applied
 * theme, so only one variant downloads. Until the captures are committed (PRODUCT_SHOTS_READY),
 * it renders a neutral frame at the same size so the layout is final and nothing shifts later.
 */
export function ProductShot({ name, alt, width, height, sizes, priority = false, className }: Props) {
  const { applied } = useTheme()
  const frame = cn("overflow-hidden rounded-lg border border-border bg-raised shadow-lg", className)

  if (!PRODUCT_SHOTS_READY) {
    return (
      <div role="img" aria-label={alt} className={frame} style={{ aspectRatio: `${width} / ${height}` }}>
        <div aria-hidden="true" className="flex h-full flex-col">
          <div className="flex items-center gap-1.5 border-b border-border px-3 py-2.5">
            <span className="size-2 rounded-full bg-border-strong" />
            <span className="size-2 rounded-full bg-border-strong" />
            <span className="size-2 rounded-full bg-border-strong" />
          </div>
          <div className="grid flex-1 grid-cols-[1fr_2fr] gap-3 p-3">
            <div className="flex flex-col gap-2 rounded-md bg-surface p-3">
              <span className="h-2 w-3/4 rounded-full bg-border" />
              <span className="h-2 w-1/2 rounded-full bg-border" />
              <span className="mt-auto h-6 rounded-md bg-accent-subtle" />
            </div>
            <div className="flex flex-col gap-2 rounded-md bg-surface p-3">
              <span className="h-1/3 rounded-md bg-accent-subtle" />
              <span className="h-2 w-2/3 rounded-full bg-border" />
              <span className="h-2 w-1/2 rounded-full bg-border" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  const base = `/landing/${name}-${applied}`
  return (
    <img
      src={`${base}.webp`}
      srcSet={priority ? `${base}-800.webp 800w, ${base}.webp ${width}w` : undefined}
      sizes={sizes}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "auto" : "async"}
      fetchPriority={priority ? "high" : "auto"}
      className={cn(frame, "block h-auto w-full")}
    />
  )
}
