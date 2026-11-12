import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { ErrorBoundary } from './components/shell/ErrorBoundary'
import './index.css'
import { initMonitoring } from './lib/monitoring'

try {
  localStorage.removeItem('auth_session')
} catch {
  // ignore
}

// Crash reporting (spec 0036): off without VITE_SENTRY_DSN, and loaded after the page.
initMonitoring()

/*
 * Landing LCP (spec 0021 AC-11). On "/" the hero headline is painted from inline markup before this
 * bundle runs. Chrome reports a text LCP entry only after its web font loads and a frame paints, and it
 * drops the entry if the element is removed first. React's first render replaces that markup, so mount
 * once the headline's entry has been reported, or after 1 s at most.
 */
function afterPrerenderedPaint(): Promise<void> {
  if (document.documentElement.dataset.prerendered !== '1' || typeof PerformanceObserver === 'undefined') return Promise.resolve()
  return new Promise((resolve) => {
    let observer: PerformanceObserver | undefined
    const done = () => { observer?.disconnect(); resolve() }
    const timer = setTimeout(done, 1000)
    try {
      observer = new PerformanceObserver((list) => {
        if (list.getEntries().length) { clearTimeout(timer); done() }
      })
      observer.observe({ type: 'largest-contentful-paint', buffered: true })
    } catch {
      clearTimeout(timer)
      done()
    }
  })
}

afterPrerenderedPaint().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <ErrorBoundary variant="app">
          <App />
        </ErrorBoundary>
      </BrowserRouter>
    </StrictMode>
  )
})