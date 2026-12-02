import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import { startThemeSync } from './shell/theme-sync'
import { startPrismThemeSync } from './theme/prism-theme'
// Geist (Vercel) — bundled offline via @fontsource-variable, before styles.css so the
// @font-face rules (and their bundled woff2) are registered when the tokens reference them.
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './styles.css'
// The Prism motion layer (V3), imported once for the whole app: the barrel brings its
// stylesheet along (`--bv-spring-*` tokens, the `off` and reduced-motion collapses) and
// arms the stored tier on <html> before the first render. Before this import the tokens
// only existed once Settings had been opened, which is why the theme's own drifting rim
// used to survive tier `off`.
import './motion'
import { bindMicroInteractions } from './motion'

async function mountApp(): Promise<void> {
  // The delegated press/hover springs (V3, M1): ONE set of listeners on the document, so
  // every button, link, role-button, summary and icon host springs on press without a
  // handler of its own. Bound once — a second call is a no-op — and unbound on unload.
  const microInteractions = bindMicroInteractions(document)
  window.addEventListener('beforeunload', microInteractions.unbind, { once: true })

  // Resolve and apply main's confirmed theme while the BrowserWindow is hidden.
  // The subscription is armed before the read, so a concurrent OS update wins.
  const stopThemeSync = await startThemeSync(window.api)
  window.addEventListener('beforeunload', stopThemeSync, { once: true })

  // Arm the Prism palette on top of that resolved theme: it paints data-palette /
  // data-theme onto <html> before the first commit, keeps them current when either
  // axis (family in localStorage, light/dark from main) changes, and reports the
  // family to main so the window background behind the renderer matches the quadrant.
  const stopPrismThemeSync = startPrismThemeSync(window.localStorage, window.api)
  window.addEventListener('beforeunload', stopPrismThemeSync, { once: true })

  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )

  // Let React commit the themed shell before asking main to reveal the window.
  requestAnimationFrame(() => window.api.themeReady())
}

void mountApp().catch((error: unknown) => {
  console.error('[app] failed to mount:', error)
})
