import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheck, Info, TriangleAlert, CircleX, Loader2 } from "lucide-react"
import { useTheme } from "@/lib/theme"

/* Spec 0019 toasts: tokens only, top right under the page header (--header-height), at most 3, 4 seconds. */
const offset = { top: "calc(var(--header-height) + 8px)" }

const Toaster = (props: ToasterProps) => {
  const { applied } = useTheme()
  return (
    <Sonner
      theme={applied}
      position="top-right"
      offset={offset}
      mobileOffset={offset}
      visibleToasts={3}
      duration={4000}
      className="toaster group"
      icons={{
        success: <CircleCheck className="size-4 text-success" />,
        info: <Info className="size-4 text-info" />,
        warning: <TriangleAlert className="size-4 text-warning" />,
        error: <CircleX className="size-4 text-danger" />,
        loading: <Loader2 className="size-4 animate-spin text-text-muted" />,
      }}
      style={
        {
          "--normal-bg": "var(--ax-raised)",
          "--normal-text": "var(--ax-text)",
          "--normal-border": "var(--ax-border)",
          "--border-radius": "var(--radius-lg)",
          "--width": "356px",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "shadow-md font-sans",
          description: "text-text-muted",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
