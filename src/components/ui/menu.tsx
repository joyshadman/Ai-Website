import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

/*
 * Spec 0019 Menu on Base UI: raised panel, shadow-md, accent-subtle highlight, destructive items in danger.
 * Base UI handles arrow keys, typeahead, Escape, and returning focus to the trigger.
 */
const Menu = MenuPrimitive.Root
const MenuTrigger = MenuPrimitive.Trigger
const MenuGroup = MenuPrimitive.Group
const MenuRadioGroup = MenuPrimitive.RadioGroup

function MenuContent({
  className,
  align = "end",
  sideOffset = 6,
  ...props
}: MenuPrimitive.Popup.Props & { align?: MenuPrimitive.Positioner.Props["align"]; sideOffset?: number }) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner align={align} sideOffset={sideOffset} className="z-50 outline-none">
        <MenuPrimitive.Popup
          className={cn(
            "min-w-44 rounded-md border border-border bg-raised p-1 text-small text-text shadow-md outline-none",
            "origin-[var(--transform-origin)] transition-[opacity,scale] duration-base ease-enter",
            "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
            "data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[ending-style]:ease-exit",
            "motion-reduce:data-[starting-style]:scale-100 motion-reduce:data-[ending-style]:scale-100",
            className
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

const itemClasses = [
  "flex cursor-default items-center gap-2 rounded-sm px-2.5 py-1.5 outline-none select-none",
  "data-[highlighted]:bg-accent-subtle",
  "data-[disabled]:pointer-events-none data-[disabled]:text-text-disabled",
  "[&_svg]:size-4 [&_svg]:shrink-0",
].join(" ")

function MenuItem({ className, destructive = false, ...props }: MenuPrimitive.Item.Props & { destructive?: boolean }) {
  return <MenuPrimitive.Item className={cn(itemClasses, destructive && "text-danger", className)} {...props} />
}

function MenuRadioItem({ className, children, ...props }: MenuPrimitive.RadioItem.Props) {
  return (
    <MenuPrimitive.RadioItem className={cn(itemClasses, "pr-8", className)} {...props}>
      {children}
      <MenuPrimitive.RadioItemIndicator className="ml-auto">
        <Check />
      </MenuPrimitive.RadioItemIndicator>
    </MenuPrimitive.RadioItem>
  )
}

function MenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
  return <MenuPrimitive.Separator className={cn("my-1 h-px bg-border", className)} {...props} />
}

function MenuLabel({ className, ...props }: MenuPrimitive.GroupLabel.Props) {
  return <MenuPrimitive.GroupLabel className={cn("px-2.5 py-1.5 text-caption font-medium text-text-muted", className)} {...props} />
}

export { Menu, MenuTrigger, MenuContent, MenuItem, MenuRadioGroup, MenuRadioItem, MenuGroup, MenuLabel, MenuSeparator }
