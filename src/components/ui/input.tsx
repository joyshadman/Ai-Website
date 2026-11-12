import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"

/* Spec 0019 Input and Textarea: 36px, border-strong edge, focus ring, danger edge when aria-invalid. */
const fieldClasses = [
  "w-full rounded-md border border-border-strong bg-bg px-3 text-small text-text",
  "placeholder:text-text-muted",
  "transition-[border-color,box-shadow] duration-fast ease-standard",
  "outline-none focus-visible:focus-ring",
  "aria-invalid:border-danger",
  "disabled:cursor-not-allowed disabled:bg-fill-disabled disabled:text-text-disabled disabled:border-border",
].join(" ")

function Input({ className, ...props }: React.ComponentProps<typeof InputPrimitive>) {
  return <InputPrimitive data-slot="input" className={cn(fieldClasses, "h-9", className)} {...props} />
}

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn(fieldClasses, "min-h-20 py-2", className)} {...props} />
}

/** An error message for a field; give it an id and point the field's aria-describedby at it. */
function FieldError({ className, ...props }: React.ComponentProps<"p">) {
  return <p role="alert" className={cn("mt-1 text-small text-danger", className)} {...props} />
}

export { Input, Textarea, FieldError }
