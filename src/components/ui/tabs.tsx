import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"

import { cn } from "@/lib/utils"

/*
 * Spec 0019 Tabs on Base UI: active tab in text color with an accent underline that slides between tabs;
 * others text-muted. Arrow keys move between tabs. Under reduced motion the underline jumps instead.
 */
const Tabs = TabsPrimitive.Root

function TabsList({ className, children, ...props }: TabsPrimitive.List.Props) {
  return (
    <TabsPrimitive.List className={cn("relative flex gap-1 border-b border-border", className)} {...props}>
      {children}
      <TabsPrimitive.Indicator
        className={cn(
          "absolute bottom-[-1px] left-0 h-0.5 rounded-full bg-accent",
          "w-[var(--active-tab-width)] translate-x-[var(--active-tab-left)]",
          "transition-[translate,width] duration-base ease-standard"
        )}
      />
    </TabsPrimitive.List>
  )
}

function TabsTab({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      className={cn(
        "-mb-px inline-flex h-9 items-center px-3 text-small font-medium text-text-muted outline-none",
        "transition-colors duration-fast ease-standard hover:text-text",
        "data-[active]:text-text focus-visible:focus-ring rounded-sm",
        "data-[disabled]:pointer-events-none data-[disabled]:text-text-disabled",
        className
      )}
      {...props}
    />
  )
}

function TabsPanel({ className, ...props }: TabsPrimitive.Panel.Props) {
  return <TabsPrimitive.Panel className={cn("pt-4 outline-none focus-visible:focus-ring", className)} {...props} />
}

export { Tabs, TabsList, TabsTab, TabsPanel }
