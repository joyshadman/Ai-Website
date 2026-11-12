import { useState } from "react"
import { toast } from "sonner"
import { Plus, Trash2, Settings2, Copy, Pencil } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input, Textarea, FieldError } from "@/components/ui/input"
import { Card, CardHeader, CardTitle, CardDescription, CardBody, CardFooter } from "@/components/ui/card"
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog"
import { Menu, MenuTrigger, MenuContent, MenuItem, MenuSeparator, MenuLabel, MenuGroup } from "@/components/ui/menu"
import { Tabs, TabsList, TabsTab, TabsPanel } from "@/components/ui/tabs"
import { Skeleton } from "@/components/ui/skeleton"
import { ThemeToggle } from "@/components/ThemeToggle"
import { useHeaderHeight } from "@/lib/layout"

/*
 * Component showcase (spec 0019 AC-9). Development builds only: App.tsx registers /dev/ui behind
 * import.meta.env.DEV. Each column scopes its theme with .theme-dark or .theme-light; dialogs and menus
 * open in a portal, so they follow the page theme (switch it with the toggle at the top).
 */
const VARIANTS = ["primary", "secondary", "outline", "ghost", "destructive", "link"] as const
const SIZES = ["sm", "md", "lg"] as const

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-caption font-medium uppercase tracking-wide text-text-muted">{title}</h3>
      {children}
    </section>
  )
}

function Column({ theme }: { theme: "dark" | "light" }) {
  const [loading, setLoading] = useState(false)
  return (
    <div className={`theme-${theme} space-y-8 rounded-xl border border-border bg-bg p-6 text-text`} style={{ colorScheme: theme }}>
      <h2 className="text-h3 font-semibold">{theme === "dark" ? "Dark" : "Light"}</h2>

      <Section title="Button: variants (rest, hover it, Tab to focus)">
        <div className="flex flex-wrap gap-2">
          {VARIANTS.map(v => <Button key={v} variant={v}>{v[0].toUpperCase() + v.slice(1)}</Button>)}
        </div>
      </Section>
      <Section title="Button: sizes and icon">
        <div className="flex flex-wrap items-center gap-2">
          {SIZES.map(s => <Button key={s} size={s}><Plus />Size {s}</Button>)}
          <Button size="icon" variant="secondary" aria-label="Settings"><Settings2 /></Button>
        </div>
      </Section>
      <Section title="Button: focused, disabled, loading">
        <div className="flex flex-wrap items-center gap-2">
          <Button className="focus-ring">Focused</Button>
          {VARIANTS.slice(0, 5).map(v => <Button key={v} variant={v} disabled>Disabled</Button>)}
          <Button loading>Saving</Button>
          <Button variant="secondary" loading={loading} onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 1500) }}>
            Click to load
          </Button>
        </div>
      </Section>

      <Section title="Input and textarea">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-small font-medium">Site name<Input className="mt-1" placeholder="My bakery" /></label>
          <label className="block text-small font-medium">Focused<Input className="mt-1 focus-ring" defaultValue="Apexium" /></label>
          <div>
            <label htmlFor={`bad-${theme}`} className="block text-small font-medium">Invalid</label>
            <Input id={`bad-${theme}`} className="mt-1" aria-invalid="true" aria-describedby={`bad-msg-${theme}`} defaultValue="no spaces allowed" />
            <FieldError id={`bad-msg-${theme}`}>Use letters and dashes only.</FieldError>
          </div>
          <label className="block text-small font-medium">Disabled<Input className="mt-1" disabled defaultValue="Read only" /></label>
          <label className="block text-small font-medium sm:col-span-2">Prompt<Textarea className="mt-1" placeholder="Describe a site." /></label>
        </div>
      </Section>

      <Section title="Card">
        <Card>
          <CardHeader>
            <CardTitle>Bakery site</CardTitle>
            <CardDescription>Draft · edited 2 hours ago</CardDescription>
          </CardHeader>
          <CardBody className="text-small text-text-muted">Cards sit on surface with a border edge and 12px corners.</CardBody>
          <CardFooter>
            <Button size="sm"><Pencil />Edit</Button>
            <Button size="sm" variant="ghost">Preview</Button>
          </CardFooter>
        </Card>
      </Section>

      <Section title="Dialog and menu (open in a portal, page theme)">
        <div className="flex flex-wrap gap-2">
          <Dialog>
            <DialogTrigger render={<Button variant="secondary" />}>Open dialog</DialogTrigger>
            <DialogContent>
              <DialogTitle>Delete this project?</DialogTitle>
              <DialogDescription>This removes the site and its versions. You can't undo this.</DialogDescription>
              <DialogFooter>
                <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
                <DialogClose render={<Button variant="destructive" />}><Trash2 />Delete project</DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Menu>
            <MenuTrigger render={<Button variant="secondary" />}>Open menu</MenuTrigger>
            <MenuContent align="start">
              <MenuGroup>
                <MenuLabel>Project</MenuLabel>
                <MenuItem><Pencil />Rename</MenuItem>
                <MenuItem><Copy />Duplicate</MenuItem>
                <MenuItem disabled>Move (disabled)</MenuItem>
              </MenuGroup>
              <MenuSeparator />
              <MenuItem destructive><Trash2 />Delete</MenuItem>
            </MenuContent>
          </Menu>
        </div>
      </Section>

      <Section title="Tabs">
        <Tabs defaultValue="chat">
          <TabsList>
            <TabsTab value="chat">Chat</TabsTab>
            <TabsTab value="versions">Versions</TabsTab>
            <TabsTab value="code">Code</TabsTab>
            <TabsTab value="locked" disabled>Locked</TabsTab>
          </TabsList>
          <TabsPanel value="chat" className="text-small text-text-muted">Chat panel.</TabsPanel>
          <TabsPanel value="versions" className="text-small text-text-muted">Versions panel.</TabsPanel>
          <TabsPanel value="code" className="text-small text-text-muted">Code panel.</TabsPanel>
        </Tabs>
      </Section>

      <Section title="Skeleton">
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2"><Skeleton className="h-3 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
        </div>
      </Section>

      <Section title="Toast (top right, under the header)">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => toast.success("Your site is live.")}>Success</Button>
          <Button size="sm" variant="secondary" onClick={() => toast.error("Couldn't publish. Check your connection and try again.")}>Error</Button>
          <Button size="sm" variant="secondary" onClick={() => toast.warning("You have 2 credits left today.")}>Warning</Button>
          <Button size="sm" variant="secondary" onClick={() => toast.info("Free credits refill at midnight.")}>Info</Button>
        </div>
      </Section>
    </div>
  )
}

export default function UiShowcase() {
  useHeaderHeight(56)
  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-bg/90 px-4 backdrop-blur">
        <p className="text-small font-semibold">Apexium UI <span className="font-normal text-text-muted">· dev only · spec 0019</span></p>
        <ThemeToggle />
      </header>
      <main className="mx-auto grid max-w-7xl gap-6 p-4 lg:grid-cols-2">
        <Column theme="dark" />
        <Column theme="light" />
      </main>
    </div>
  )
}
