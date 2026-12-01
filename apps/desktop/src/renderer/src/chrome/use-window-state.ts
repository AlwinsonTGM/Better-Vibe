import { useEffect, useState } from 'react'
import type { ChromeWindowState } from '../../../shared/ipc'

/** Before main answers (or in a test with no preload) the window is neither maximized nor full-screen. */
export const INITIAL_WINDOW_STATE: ChromeWindowState = { maximized: false, fullScreen: false }

/**
 * The window's maximize / full-screen state for the chrome bar's window controls
 * (v2, V1). Two sources, one state: a read on mount (so a window that LAUNCHES
 * maximized paints the right glyph immediately instead of after the first resize) and
 * a main -> renderer push on every transition (`trackChromeWindowState`).
 *
 * Every call is guarded: the bar renders in unit tests and in any renderer without the
 * preload bridge, where `window.api` is absent — a missing bridge must leave the
 * buttons inert, never throw during render.
 */
export function useWindowState(): ChromeWindowState {
  const [state, setState] = useState<ChromeWindowState>(INITIAL_WINDOW_STATE)
  useEffect(() => {
    const api = window.api
    if (!api?.getWindowState) return
    let alive = true
    void api
      .getWindowState()
      .then((next) => {
        if (alive) setState(next)
      })
      .catch(() => {
        // A dead/unavailable main leaves the default state; the buttons still send.
      })
    const unsubscribe = api.onWindowState((next) => setState(next))
    return () => {
      alive = false
      unsubscribe()
    }
  }, [])
  return state
}
