import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/*
 * tailwind-merge must know the design token names (spec 0019): otherwise it reads `text-small` as a color
 * and drops it next to `text-text-muted`. Keep these lists in step with src/styles/tokens.css.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["caption", "small", "body", "h4", "h3", "h2", "h1", "display", "display-lg"],
      color: [
        "bg", "surface", "raised", "border", "border-strong", "text", "text-muted", "text-disabled",
        "accent", "accent-hover", "on-accent", "accent-text", "accent-subtle",
        "success", "warning", "danger", "danger-fill", "danger-fill-hover", "info",
        "success-subtle", "warning-subtle", "danger-subtle", "info-subtle", "fill-disabled", "overlay",
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
