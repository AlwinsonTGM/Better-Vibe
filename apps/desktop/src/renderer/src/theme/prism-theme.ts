import { useSyncExternalStore } from 'react'
import type { ResolvedTheme } from '../../../shared/ipc'
import { getResolvedTheme, subscribeThemeState } from '../shell/resolved-theme-store'
import {
  DEFAULT_PALETTE,
  readPalette,
  writePalette,
  type PaletteId,
  type PaletteStorage,
} from './palette-store'

/**
 * Live Prism palette state: the chosen family, kept in sync with the app's resolved
 * light/dark theme, and written onto the document root as the two data attributes the
 * ported quadrant blocks key off (`data-palette`, `data-theme` — see prism-tokens.css).
 *
 * Two sources feed one pair of attributes: the family lives here (renderer-only,
 * localStorage), the light/dark half comes from main's existing `theme:status` push via
 * resolved-theme-store. Subscribing to BOTH is what makes a quadrant switch live — no
 * restart, and no change to the shared theme IPC contract.
 */

/** The bit of a document root this module writes — injectable so tests need no DOM. */
export interface ThemeRoot {
  dataset: { palette?: string; theme?: string }
}

let currentPalette: PaletteId = DEFAULT_PALETTE

const listeners = new Set<() => void>()

export function getPalette(): PaletteId {
  return currentPalette
}

export function subscribePalette(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function usePalette(): PaletteId {
  return useSyncExternalStore(subscribePalette, getPalette)
}

/**
 * Write a family + resolved theme onto the document root. Both attributes are always
 * set together: a half-written pair would match no quadrant block and silently fall
 * back to the app's original tokens, which reads as a broken theme rather than a bug.
 */
export function applyPrismTheme(
  root: ThemeRoot,
  palette: PaletteId,
  resolved: ResolvedTheme,
): void {
  root.dataset.palette = palette
  root.dataset.theme = resolved
}

/** Choose a family: persist it, repaint every quadrant subscriber, no restart needed. */
export function setPalette(storage: PaletteStorage, palette: PaletteId): void {
  writePalette(storage, palette)
  if (palette === currentPalette) return
  currentPalette = palette
  for (const listener of listeners) listener()
}

/**
 * Arm the palette while the window is still hidden (main.tsx), then keep it armed:
 * hydrate the family from storage, paint it against the resolved theme that main just
 * confirmed, and repaint on either axis changing. Returns the teardown.
 */
export function startPrismThemeSync(
  storage: PaletteStorage,
  root: ThemeRoot = document.documentElement,
): () => void {
  currentPalette = readPalette(storage)
  const apply = (): void => applyPrismTheme(root, currentPalette, getResolvedTheme())
  const unsubscribeTheme = subscribeThemeState(apply)
  const unsubscribePalette = subscribePalette(apply)
  apply()
  return () => {
    unsubscribeTheme()
    unsubscribePalette()
  }
}
