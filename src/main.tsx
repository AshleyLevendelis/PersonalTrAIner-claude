import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { getAppearance, applyAppearance } from '@/lib/appearance-store'
import { AppearanceProvider } from '@/hooks/useAppearance'
import { AppErrorBoundary } from '@/components/AppErrorBoundary'
import { installChunkReload } from '@/lib/chunk-reload'
import { resumeTesterLogAtStart } from '@/lib/tester-log'

// Stamp the appearance attributes onto <html> BEFORE the first render, so a
// non-default theme/accent never flashes the default one on a cold load.
applyAppearance(getAppearance())

// A plain import() whose file a deploy took away reloads the page once (run 7, H30; lib/chunk-reload.ts).
installChunkReload()

// A TESTER'S PHONE RECORDS FROM THE FIRST LINE (tester toolkit, 25 Nov 2026), so a crash while the app opens is kept.
// Nothing at all on a phone whose person has not agreed (tester-log.ts).
resumeTesterLogAtStart()

// AppearanceProvider wraps <App/> rather than living inside it, so it sits
// above App's early-return paths (onboarding, loading) and is available to
// every screen regardless of which branch renders.
// AppErrorBoundary sits OUTSIDE AppearanceProvider, not inside it. A render
// throw in the provider itself — or in anything it reads at mount — would
// otherwise escape past the boundary to the same blank page it exists to
// prevent. Outermost is the only position where it catches everything.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <AppearanceProvider>
        <App />
      </AppearanceProvider>
    </AppErrorBoundary>
  </StrictMode>,
)

// The offline shell (audit §9.1). Registered AFTER the first render and only
// in a production build:
//
//   - after render, because a service worker install competing with the
//     initial page load makes the thing it exists to improve slower;
//   - production only, because a caching worker in front of Vite's dev server
//     fights hot reload and produces "why is my change not showing" bugs that
//     cost more than the feature is worth in dev.
//
// Failure is silent and total: if registration rejects (an unsupported
// browser, a private window, an https requirement), the app carries on
// exactly as it did before it existed. See public/sw.js for what it caches
// and — more importantly — what it refuses to.
// NOT INSIDE THE PHONE APP (20 Nov 2026): there the whole app ships inside the install, so it already opens with no
// signal, and the iPhone's web view refuses service workers for the app's own address anyway.
const inPhoneApp = !!(window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
if (import.meta.env.PROD && 'serviceWorker' in navigator && !inPhoneApp) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
    // SAVE THE WHOLE APP TO THE PHONE once the page is idle (10 Nov 2026, a gym with no Wi-Fi): the worker fetches
    // every file this version is made of, so a sheet never opened at home still opens with no signal. Asked on
    // every open, because the worker file itself does not change with a release; it skips what it already holds.
    void navigator.serviceWorker.ready.then(registration => {
      const ask = () => registration.active?.postMessage('warm-assets')
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
      if (w.requestIdleCallback) w.requestIdleCallback(ask, { timeout: 6000 })
      else setTimeout(ask, 3000)
    }).catch(() => {})
  })
}
// THE PHONE APP'S NOTIFICATIONS (23 Nov 2026): listen as early as possible, so a tap that started the app still opens
// the tab it names. The plugin itself is loaded by a dynamic import inside native-push.ts.
if (inPhoneApp) void import('./lib/native-push').then(m => m.listenForNativePush()).catch(() => {})
// A PHONE SOMEBODY SIGNED OUT OF WITH NO SIGNAL still gets their messages until it gives up its address: tried on opening
// and whenever the signal comes back (push-release.ts; the key is push-keys.ts FORGET_KEY).
const settlePush = () => { try { if (localStorage.getItem('push-forget-v1')) void import('./lib/push-release').then(m => m.settleOwedPush()).catch(() => {}) } catch { /* private window */ } }
settlePush()
window.addEventListener('online', settlePush)
// THE COACH'S LISTEN BUTTON ON ANDROID (his device test, 29 Nov 2026, W4): the web view has no voice of its own, so the
// phone's text-to-speech stands in for it (native-speech.ts).
// THE PHONE'S BACK (B4, the lead's review): the native shell asks the page what Back should do (back-closes.ts).
if (inPhoneApp) void import('./lib/back-closes').then(m => m.installPhoneBack()).catch(() => {})
if (inPhoneApp) void import('./lib/native-speech').then(m => m.installPhoneSpeech()).catch(() => {})
// THE HEART RATE STRAP (option 3, strap-live.ts): a strap paired on this phone is connected when the app opens and when
// it comes back to the front, so the timer and the workout have the live number without a trip to Profile.
if (inPhoneApp) {
  const strap = () => void import('./lib/strap-live').then(m => { if (m.pairedStrap()) void m.connectPairedStrap() }).catch(() => {})
  strap()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') strap()
    // Going to the back is where the phone may close the app: the session's readings are written down first.
    else void import('./lib/strap-live').then(m => m.flushStrapReadings()).catch(() => {})
  })
}
