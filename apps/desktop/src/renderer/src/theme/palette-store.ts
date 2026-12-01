/**
 * Prism palette store — which of Obsidian Prism's three palette families the app
 * paints with. The donor splits its themes into six quadrants: three families
 * (obsidian / titanium / warm) × the app's existing light/dark resolution. This module
 * owns only the FAMILY axis; dark vs light stays with the app's main-owned
 * `theme:set` preference, so `system` keeps following the OS and every one of the six
 * quadrants is reachable by combining the two.
 *
 * Like the composer drafts (#60) and the sidebar's collapsed/width state, the CHOICE is
 * renderer-only display state, so it lives in localStorage: no persistence store and no
 * file of its own. A pure module over an INJECTED storage seam — tests pass a fake and
 * render code passes `window.localStorage`. Reading must never throw into a render and
 * writing must never throw from a click, so both paths swallow an absent key, a
 * malformed value, and a quota/security exception.
 *
 * The only thing that leaves the renderer is the family id (`theme:palette`), so main
 * can paint the same quadrant's canvas BEHIND the renderer — see `prism-theme.ts`.
 *
 * The default is `obsidian` — the donor's flagship quadrant, and the app's first-launch
 * look (Obsidian Dark: #09090B sidebar / #0E0E11 canvas).
 */

import {
  DEFAULT_THEME_PALETTE,
  THEME_PALETTES,
  isThemePalette,
  type ThemePalette,
} from '../../../shared/ipc'

/** The single localStorage key holding the chosen palette family. */
export const PALETTE_STORAGE_KEY = 'better-vibe:prism-palette:v1'

/** The slice of the Web Storage API we depend on — `window.localStorage` satisfies it. */
export interface PaletteStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/**
 * The family list is owned by the shared IPC contract (`shared/ipc/theme.ts`), because
 * main needs it too: the window paints the quadrant's canvas behind the renderer.
 * `PaletteId` is the same type, so the two sides can never drift.
 */
export const PALETTE_IDS = THEME_PALETTES

/** A palette FAMILY. The resolved light/dark theme picks the quadrant within it. */
export type PaletteId = ThemePalette

export const DEFAULT_PALETTE: PaletteId = DEFAULT_THEME_PALETTE

/** A stored value is a palette only when it is exactly one of the three ids. */
export function isPaletteId(value: unknown): value is PaletteId {
  return isThemePalette(value)
}

/** One palette family, as the settings switcher needs it. */
export interface PaletteOption {
  id: PaletteId
  /** The family name shown above the swatch. */
  label: string
  /** One line on the family's character, from the donor's own descriptions. */
  character: string
  /** Quadrant names, so the switcher can say which look is live right now. */
  darkLabel: string
  lightLabel: string
  /**
   * Swatch colours straight from the donor's quadrant blocks — canvas, sidebar and
   * accent — so the preview is the real palette rather than an approximation.
   */
  dark: PaletteSwatch
  light: PaletteSwatch
}

export interface PaletteSwatch {
  canvas: string
  sidebar: string
  accent: string
}

export const PALETTES: readonly PaletteOption[] = [
  {
    id: 'obsidian',
    label: 'Obsidian',
    character: 'Zero-cast neutral black glass; the flagship.',
    darkLabel: 'Obsidian Dark',
    lightLabel: 'Daylight Crystal',
    dark: { canvas: '#0e0e11', sidebar: '#09090b', accent: '#5b89d6' },
    light: { canvas: '#f4f7fb', sidebar: '#e8eef6', accent: '#2563eb' },
  },
  {
    id: 'titanium',
    label: 'Titanium',
    character: 'Indigo-black metal with cobalt light.',
    darkLabel: 'Titanium Indigo',
    lightLabel: 'Titanium Nebula',
    dark: { canvas: '#0b0d14', sidebar: '#080a10', accent: '#669df6' },
    light: { canvas: '#f6f7fb', sidebar: '#eff1f7', accent: '#3b78e7' },
  },
  {
    id: 'warm',
    label: 'Warm',
    character: 'Editorial warm neutrals; clay and alabaster.',
    darkLabel: 'Warm Charcoal',
    lightLabel: 'Warm Alabaster',
    dark: { canvas: '#141413', sidebar: '#10100f', accent: '#d97757' },
    light: { canvas: '#f6f4ee', sidebar: '#ebe6dc', accent: '#c96442' },
  },
] as const

export function paletteOption(id: PaletteId): PaletteOption {
  const option = PALETTES.find((candidate) => candidate.id === id)
  // PALETTE_IDS and PALETTES are declared together; the fallback keeps the type total.
  return option ?? (PALETTES[0] as PaletteOption)
}

/** The quadrant name for a family at a resolved theme — what the switcher displays. */
export function paletteQuadrantLabel(id: PaletteId, resolved: 'light' | 'dark'): string {
  const option = paletteOption(id)
  return resolved === 'dark' ? option.darkLabel : option.lightLabel
}

/** A stored value is a palette only when it is exactly one of the three ids. */
export function parsePalette(raw: string | null): PaletteId {
  return isPaletteId(raw) ? raw : DEFAULT_PALETTE
}

/** Read the persisted family, defaulting on an absent/tampered/unavailable store. */
export function readPalette(storage: PaletteStorage): PaletteId {
  try {
    return parsePalette(storage.getItem(PALETTE_STORAGE_KEY))
  } catch (error) {
    console.error('[prism] failed to read palette:', error)
    return DEFAULT_PALETTE
  }
}

/** Persist the family; best-effort so a storage failure never blocks a live switch. */
export function writePalette(storage: PaletteStorage, palette: PaletteId): void {
  try {
    storage.setItem(PALETTE_STORAGE_KEY, palette)
  } catch (error) {
    console.error('[prism] failed to persist palette:', error)
  }
}
