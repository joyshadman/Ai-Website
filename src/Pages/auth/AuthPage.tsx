import { Link, useParams, useSearchParams } from "react-router-dom"
import { AuthView } from "@daveyplate/better-auth-ui"
import { Check } from "lucide-react"
import { AuthUI } from "@/provider"

// Google's redirect carries the API's refusal with underscores for spaces. Only these are shown.
const SIGNUP_REFUSALS = [
  "An account already exists for this email address. Please sign in with the address you first used.",
  "Please use a permanent email address.",
  "Too many new accounts from this network today. Please try again tomorrow.",
]

const copy = {
  title: "Sign in to start building",
  line: "One account for all your sites. New here? Signing in creates your account.",
  points: [
    "Free AI models, with a fallback when one is busy.",
    "Edit everything on a visual canvas.",
    "Publish with one click and share the link.",
  ],
}

/**
 * Sign in and sign up (spec 0022). better-auth-ui's AuthView renders the Google and email code steps;
 * it reads the design tokens through the shadcn aliases in tokens.css, so nothing here overrides it.
 */
export default function AuthPage() {
  const { pathname } = useParams()
  const [searchParams] = useSearchParams()
  const returnedError = searchParams.get("error")?.replaceAll("_", " ") ?? ""
  const signupRefusal = SIGNUP_REFUSALS.includes(returnedError) ? returnedError : null

  return (
    <div className="grid min-h-screen bg-bg text-text lg:grid-cols-2">
      {/* Brand panel, wide screens only */}
      <section
        aria-labelledby="auth-title"
        className="hidden flex-col justify-center border-r border-border bg-surface px-16 pt-[calc(var(--header-height)+48px)] pb-16 lg:flex"
      >
        <div className="max-w-md">
          <h1 id="auth-title" className="text-h1 font-semibold">
            {copy.title}
          </h1>
          <p className="mt-4 text-body text-text-muted">{copy.line}</p>
          <ul className="mt-10 flex flex-col gap-4">
            {copy.points.map(point => (
              <li key={point} className="flex items-start gap-3 text-body text-text">
                <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent-subtle text-accent-text">
                  <Check className="size-4" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Form */}
      <section
        aria-label="Sign in form"
        className="flex flex-col items-center justify-center px-4 pt-[calc(var(--header-height)+32px)] pb-16 sm:px-6"
      >
        <div className="mb-8 max-w-md text-center lg:hidden">
          {/* Only one h1 is ever displayed: this one below 1024 px, the panel's above it. */}
          <h1 className="text-h2 font-semibold">{copy.title}</h1>
          <p className="mt-3 text-small text-text-muted">{copy.line}</p>
        </div>

        <div className="w-full max-w-[400px]">
          {signupRefusal && (
            <div role="alert" className="mb-4 rounded-md border border-danger bg-danger-subtle px-4 py-3 text-small text-text">
              {signupRefusal}
            </div>
          )}
          <AuthUI>
            <AuthView pathname={pathname} classNames={{ base: "w-full max-w-none rounded-lg border-border bg-raised shadow-lg" }} />
          </AuthUI>
          <p className="mt-4 text-center text-caption text-text-muted">
            By continuing, you agree to the <Link to="/terms" className="text-accent-text underline underline-offset-4 hover:decoration-2">Terms</Link> and the{" "}
            <Link to="/privacy" className="text-accent-text underline underline-offset-4 hover:decoration-2">Privacy policy</Link>.
          </p>
        </div>
      </section>
    </div>
  )
}
