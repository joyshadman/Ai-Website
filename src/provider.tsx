import React from "react"
import { AuthUIProvider } from "@daveyplate/better-auth-ui"
import { authClient } from "@/lib/auth-client"
import { getAppOrigin } from "@/config/env"
import { useNavigate, NavLink } from "react-router-dom"

const AuthLink = ({ href, className, children }: {
  href: string
  className?: string
  children: React.ReactNode
}) => (
  <NavLink to={href} className={className}>
    {children}
  </NavLink>
)

/**
 * better-auth-ui's provider. It is large (its forms pull in zod), so it wraps only the three places that
 * use better-auth-ui (the auth page, Settings, and the navbar account button), never the whole app.
 * That keeps it out of the landing page's first download (spec 0021 AC-11).
 */
export function AuthUI({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  return (
    <AuthUIProvider
      authClient={authClient}
      baseURL={getAppOrigin()}
      navigate={navigate}
      Link={AuthLink}
      social={{ providers: ["google"] }}
      credentials={false}
      emailOTP // sign in with a 6 digit email code (spec 0022)
      deleteUser // the Delete account card in Settings (spec 0035; the API allows it)
    >
      {children}
    </AuthUIProvider>
  )
}