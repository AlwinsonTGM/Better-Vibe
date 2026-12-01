import type { ResolvedTheme, ThemePreference } from '../../shared/ipc'

/** Resolve `system` through Electron's current OS appearance. */
export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

/**
 * BrowserWindow paints this colour before and behind the renderer. Keep these
 * literals aligned with the default Prism quadrant's canvas: Obsidian Dark
 * (#0e0e11, theme/prism-tokens.css) and its daylight sibling Daylight Crystal
 * (#f4f7fb). A non-default palette can only differ here in the strip the renderer
 * does not cover, which is why these two are the only literals main owns.
 */
export const THEME_BACKGROUND: Record<ResolvedTheme, string> = {
  light: '#f4f7fb',
  dark: '#0e0e11',
}
