import { Monitor, Moon, Sun } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { Menu, MenuTrigger, MenuContent, MenuRadioGroup, MenuRadioItem } from "@/components/ui/menu"
import { useTheme, type ThemePreference } from "@/lib/theme"
import { cn } from "@/lib/utils"

const OPTIONS: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: "system", label: "System", Icon: Monitor },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "light", label: "Light", Icon: Sun },
]

/** Theme menu (spec 0019 AC-2). Renders nothing while light mode is behind its flag (AC-3). */
export function ThemeToggle({ className }: { className?: string }) {
  const { preference, applied, setPreference, enabled } = useTheme()
  if (!enabled) return null
  const Current = applied === "light" ? Sun : Moon
  return (
    <Menu>
      <MenuTrigger
        aria-label={`Theme: ${OPTIONS.find(o => o.value === preference)?.label}`}
        className={cn(buttonVariants({ variant: "ghost", size: "icon" }), className)}
      >
        <Current />
      </MenuTrigger>
      <MenuContent>
        <MenuRadioGroup value={preference} onValueChange={v => setPreference(v as ThemePreference)}>
          {OPTIONS.map(({ value, label, Icon }) => (
            <MenuRadioItem key={value} value={value} closeOnClick>
              <Icon />
              {label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  )
}

/** The same choice as a row of three buttons, for Settings. */
export function ThemeSetting() {
  const { preference, setPreference, enabled } = useTheme()
  if (!enabled) return null
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex gap-1 rounded-md border border-border bg-surface p-1">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={preference === value}
          onClick={() => setPreference(value)}
          className={cn(
            "inline-flex h-8 items-center gap-2 rounded-sm px-3 text-small font-medium text-text-muted",
            "transition-colors duration-fast ease-standard hover:text-text focus-visible:focus-ring",
            "aria-checked:bg-accent-subtle aria-checked:text-text [&_svg]:size-4"
          )}
        >
          <Icon />
          {label}
        </button>
      ))}
    </div>
  )
}
