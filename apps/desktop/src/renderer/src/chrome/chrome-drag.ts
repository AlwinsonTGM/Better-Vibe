/**
 * Frameless-window platform rules for the chrome bar (v2, V1).
 *
 * Stripping the OS frame moves three OS behaviours into the renderer, and they do NOT
 * land in the same place on every platform — so the platform decisions live here as
 * pure functions instead of as scattered `userAgent` reads inside the JSX.
 */

export type ChromePlatform = 'mac' | 'windows' | 'other'

/**
 * The window platforms that matter to this bar. macOS is the only one where the OS
 * still DRAWS something (the traffic lights under `titleBarStyle: 'hiddenInset'`), so
 * it is the one where our own window controls must stay hidden.
 */
export function chromePlatformOf(userAgent: string): ChromePlatform {
  if (/Macintosh|Mac OS X/i.test(userAgent)) return 'mac'
  if (/Windows/i.test(userAgent)) return 'windows'
  return 'other'
}

/**
 * Whether the bar must toggle maximize on a double-click ITSELF.
 *
 * On Windows it must NOT: the bar is a `-webkit-app-region: drag` strip, which Electron
 * exposes to the OS as a caption, and Windows answers a caption double-click with
 * WM_NCLBUTTONDBLCLK -> maximize/restore on its own. Handling it in the renderer there
 * would toggle twice per double-click (once native, once ours) and leave the window
 * exactly where it started.
 *
 * Everywhere else (Linux today; macOS keeps its native title-bar behaviour) nothing
 * implements it, so the bar does.
 */
export function handlesBarDoubleClick(platform: ChromePlatform): boolean {
  return platform !== 'windows'
}

/** Whether the bar draws the min/max/close cluster (macOS shows the native traffic lights instead). */
export function showsWindowControls(platform: ChromePlatform): boolean {
  return platform !== 'mac'
}

/**
 * Whether a double-click event landed on an INTERACTIVE child of the bar. Every control
 * cluster opts out of the drag region with `data-no-drag`; a double-click that started on
 * one of them belongs to that control, never to the window.
 */
export function isInteractiveChromeTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false
  return (target as Element).closest('[data-no-drag]') !== null
}
