import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"

const lockupMask = "url(/brand/apexium-lockup.svg) center / contain no-repeat"
const markMask = "url(/brand/apexium-mark.svg) center / contain no-repeat"

/**
 * Brand lockup linking home (spec 0018): drawn as a mask over the brand SVG so `currentColor` sets its
 * color. Shows the mark alone below 360 px unless `full` is set.
 */
export function BrandLink({ className, full = false, onClick }: { className?: string; full?: boolean; onClick?: () => void }) {
  return (
    <Link
      to="/"
      aria-label="Apexium AI home"
      onClick={onClick}
      className={cn("inline-flex items-center rounded-md text-text outline-none focus-visible:focus-ring", className)}
    >
      <span
        aria-hidden="true"
        className={cn("h-7 aspect-[5.59] bg-current", full ? "block" : "hidden min-[360px]:block")}
        style={{ mask: lockupMask, WebkitMask: lockupMask }}
      />
      {!full && (
        <span
          aria-hidden="true"
          className="block min-[360px]:hidden size-7 bg-current"
          style={{ mask: markMask, WebkitMask: markMask }}
        />
      )}
    </Link>
  )
}
