import * as React from "react"

import { cn } from "@/lib/utils"

/* Spec 0019 Skeleton: a raised block with a slow opacity pulse that stops under reduced motion. */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("rounded-md bg-raised animate-pulse motion-reduce:animate-none", className)}
      {...props}
    />
  )
}

export { Skeleton }
