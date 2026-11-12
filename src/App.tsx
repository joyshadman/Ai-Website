import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { lazy, Suspense, useEffect } from 'react'
import Home from './Pages/Home'
import AppShell from './components/shell/AppShell'
import { lazyPage } from './lib/lazyPage'
import NotFound from './Pages/NotFound'
import { Toaster } from './components/ui/sonner'

// Every page but Home loads on demand, so the landing page downloads only what it needs (spec 0021 AC-11).
const Community = lazyPage(() => import('./Pages/Community'))
const Price = lazyPage(() => import('./Pages/Price'))
const Project = lazyPage(() => import('./Pages/Project'))
const Builder = lazyPage(() => import('./Pages/Builder'))
const EditorPage = lazyPage(() => import('./Pages/EditorPage'))
const SiteView = lazyPage(() => import('./Pages/SiteView'))
const AuthPage = lazyPage(() => import('./Pages/auth/AuthPage'))
const Settings = lazyPage(() => import('./Pages/Setting'))
const Privacy = lazyPage(() => import('./Pages/legal/Privacy'))
const Terms = lazyPage(() => import('./Pages/legal/Terms'))
import { authClient } from './lib/auth-client'
import { setMonitoringUser } from './lib/monitoring'

// Component showcase (spec 0019 AC-9): development builds only, so production never ships it.
const UiShowcase = import.meta.env.DEV ? lazy(() => import('./dev/UiShowcase')) : null

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { data: session, isPending } = authClient.useSession()

  useEffect(() => {
    if (!isPending && !session?.user) {
      navigate('/auth/signin', {
        replace: true,
        state: { from: location.pathname },
      })
    }
  }, [isPending, session?.user, navigate, location.pathname])

  if (isPending) {
    return (
      <div role="status" className="min-h-screen bg-bg flex items-center justify-center">
        <div aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        <span className="sr-only">Loading</span>
      </div>
    )
  }

  if (!session?.user) return null

  return <>{children}</>
}

/** The old one m spelling (spec 0020): redirect to /community, keeping the query string and hash. */
function ComunityRedirect() {
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: '/community', search, hash }} replace />
}

const App = () => {
  // Crash reports carry only the signed in user's opaque id (spec 0036).
  const { data: session } = authClient.useSession()
  const userId = session?.user?.id ?? null
  useEffect(() => setMonitoringUser(userId), [userId])
  return (
    <>
      {/* Toasts sit below the current page header (--header-height, set by each layout), spec 0019 AC-7. */}
      <Toaster />
      <Routes>
        {/* Every page renders through the one shell (spec 0020). */}
        <Route element={<AppShell />}>
          {UiShowcase && (
            <Route path="/dev/ui" element={<Suspense fallback={null}><UiShowcase /></Suspense>} />
          )}
          <Route path="/" element={<Home />} />
          <Route path="/community" element={<Community />} />
          <Route path="/comunity" element={<ComunityRedirect />} />
          <Route path="/price" element={<Price />} />
          <Route
            path="/project"
            element={
              <ProtectedRoute>
                <Project />
              </ProtectedRoute>
            }
          />
          <Route
            path="/project/:projectId"
            element={
              <ProtectedRoute>
                <Builder />
              </ProtectedRoute>
            }
          />
          <Route path="/preview/:projectId" element={<SiteView />} />
          <Route path="/editor/:projectId" element={<ProtectedRoute><EditorPage /></ProtectedRoute>} />
          <Route path="/auth/:pathname" element={<AuthPage />} />
          <Route
            path="/account/settings"
            element={
              <ProtectedRoute>
                <Settings />
              </ProtectedRoute>
            }
          />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  )
}

export default App
