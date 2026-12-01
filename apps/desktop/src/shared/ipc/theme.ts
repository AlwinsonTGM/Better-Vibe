/** Theme channels merged into the shared IPC contract. */
export const themeChannels = {
  /** Renderer -> main: read the main-owned theme state. */
  themeGet: 'theme:get',
  /** Renderer -> main: persist and apply a theme preference. */
  themeSet: 'theme:set',
  /** Renderer -> main: report the Prism palette family, so the window paints it. */
  themePalette: 'theme:palette',
  /** Main -> renderer: theme state changed. */
  themeStatus: 'theme:status',
  /** Renderer -> main: the themed app shell is ready to become visible. */
  themeReady: 'theme:ready',
} as const

export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const

/** The persisted preference. `system` follows Electron's native theme. */
export type ThemePreference = (typeof THEME_PREFERENCES)[number]

/** Guard renderer input at the untyped IPC boundary. */
export function isThemePreference(value: unknown): value is ThemePreference {
  return (THEME_PREFERENCES as readonly unknown[]).includes(value)
}

export interface SetThemeArgs {
  preference: ThemePreference
}

export type ResolvedTheme = 'light' | 'dark'

/**
 * Obsidian Prism's three palette FAMILIES (T1). Crossed with `resolved` they are the
 * six quadrants the renderer paints; the renderer owns the choice (localStorage) and
 * the full token set, so this list exists on the shared side for one reason: main has
 * to know which canvas colour to paint BEHIND the renderer (the window background
 * that shows in a resize seam, before the renderer has repainted it).
 */
export const THEME_PALETTES = ['obsidian', 'titanium', 'warm'] as const

export type ThemePalette = (typeof THEME_PALETTES)[number]

/** The flagship quadrant's family — what main paints before the renderer reports. */
export const DEFAULT_THEME_PALETTE: ThemePalette = 'obsidian'

/** Guard renderer input at the untyped IPC boundary. */
export function isThemePalette(value: unknown): value is ThemePalette {
  return (THEME_PALETTES as readonly unknown[]).includes(value)
}

export interface SetThemePaletteArgs {
  palette: ThemePalette
}

export interface ThemeState {
  preference: ThemePreference
  resolved: ResolvedTheme
  /** The palette family whose canvas the window is currently painted with. */
  palette: ThemePalette
}
