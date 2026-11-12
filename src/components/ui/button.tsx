import * as React from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"

/* Spec 0019 Button: brand utilities only, 8px corners, 36px default, the spec 0018 focus ring. */
const buttonVariants = cva(
  [
    "group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent",
    "text-small font-medium whitespace-nowrap select-none outline-none",
    "transition-[background-color,border-color,color,box-shadow,transform] duration-fast ease-standard",
    "focus-visible:focus-ring",
    "disabled:pointer-events-none disabled:bg-fill-disabled disabled:text-text-disabled disabled:shadow-none disabled:translate-y-0",
    "aria-busy:pointer-events-none",
    "motion-reduce:hover:translate-y-0",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ].join(" "),
  {
    variants: {
      variant: {
        primary: "bg-accent text-on-accent hover:bg-accent-hover hover:-translate-y-px hover:shadow-sm",
        secondary: "bg-surface border-border text-text hover:bg-raised",
        outline: "bg-transparent border-border-strong text-text hover:bg-raised",
        ghost: "bg-transparent text-text hover:bg-accent-subtle disabled:bg-transparent",
        destructive: "bg-danger-fill text-on-accent hover:bg-danger-fill-hover hover:-translate-y-px hover:shadow-sm",
        link: "h-auto px-0 bg-transparent text-accent-text underline-offset-4 hover:underline disabled:bg-transparent",
      },
      size: {
        sm: "h-8 px-3",
        md: "h-9 px-4",
        lg: "h-10 px-5 text-body",
        icon: "size-9 p-0",
      },
    },
    compoundVariants: [{ variant: "link", className: "h-auto px-0" }],
    defaultVariants: { variant: "primary", size: "md" },
  }
)

type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    /** Shows a spinner, keeps the width, sets aria-busy, and blocks clicks. */
    loading?: boolean
  }

function Button({ className, variant, size, loading = false, children, disabled, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      aria-busy={loading || undefined}
      disabled={disabled}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? (
        <>
          <Loader2 aria-hidden="true" className="absolute animate-spin" />
          <span className="invisible inline-flex items-center gap-2">{children as React.ReactNode}</span>
        </>
      ) : (
        children
      )}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
export type { ButtonProps }
