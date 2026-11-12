import { AccountSettingsCards, SecuritySettingsCards } from '@daveyplate/better-auth-ui'
import { AuthUI } from '@/provider'
import { Card, CardBody, CardDescription, CardTitle } from '@/components/ui/card'
import { ThemeSetting } from '@/components/ThemeToggle'
import { useTheme } from '@/lib/theme'

// better-auth-ui's cards on the design tokens (spec 0027). Its buttons read the shadcn aliases (spec 0022).
const cardStyles = {
  base: 'rounded-lg border-border bg-surface text-text shadow-sm',
  footer: 'border-t border-border bg-raised',
}

/** Account settings (spec 0027). */
const Setting = () => {
  const { enabled } = useTheme()
  return (
    <div className="bg-bg px-4 pb-24 pt-[calc(var(--header-height)+48px)] text-text sm:px-6">
      <div className="mx-auto w-full max-w-2xl space-y-8">
        <header>
          <h1 className="text-h1 font-semibold">Account settings</h1>
          <p className="mt-2 text-body text-text-muted">Your name, email, sessions, theme, and account.</p>
        </header>
        {/* Theme choice (spec 0019 AC-2); hidden while light mode is behind its flag (AC-3). */}
        {enabled && (
          <Card>
            <CardBody className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <CardTitle>Appearance</CardTitle>
                <CardDescription>Follow your device, or pick dark or light.</CardDescription>
              </div>
              <ThemeSetting />
            </CardBody>
          </Card>
        )}
        <AuthUI>
          <AccountSettingsCards classNames={{ card: cardStyles }} />
          {/* Sessions and account deletion (spec 0035: the privacy page points here). */}
          <h2 className="pt-4 text-h3 font-semibold">Security</h2>
          <SecuritySettingsCards classNames={{ card: cardStyles }} />
        </AuthUI>
      </div>
    </div>
  )
}

export default Setting
