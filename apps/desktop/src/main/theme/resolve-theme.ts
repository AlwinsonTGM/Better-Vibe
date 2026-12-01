import type { ResolvedTheme, ThemePalette, ThemePreference } from '../../shared/ipc'

/** Resolve `system` through Electron's current OS appearance. */
export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

/**
 * BrowserWindow paints this colour before and behind the renderer, so it has to be
 * the canvas of the quadrant the renderer is painting — otherwise a resize shows a
 * one-frame strip of the wrong palette. The renderer reports its family over
 * `theme:palette` as soon as it arms (before the window is revealed), which is what
 * keeps this in step; these literals are therefore the only palette values main owns.
 *
 * They are the donor quadrants' canvas colours (`--bv-surface-0` of each block in
 * `renderer/src/theme/prism-tokens.css`, which is also what `PaletteControl`
 * previews). `e2e/prism-theme.spec.ts` pins the CSS side of each pair; a drift here
 * shows up as a wrong-coloured seam rather than a failed render, so change both
 * together.
 */
export const PRISM_CANVAS: Record<ThemePalette, Record<ResolvedTheme, string>> = {
  obsidian: { dark: '#0e0e11', light: '#f4f7fb' },
  titanium: { dark: '#0b0d14', light: '#f6f7fb' },
  warm: { dark: '#141413', light: '#f6f4ee' },
}

/** The window background for one palette quadrant. Total: every palette is listed. */
export function themeBackground(palette: ThemePalette, resolved: ResolvedTheme): string {
  return PRISM_CANVAS[palette][resolved]
}
