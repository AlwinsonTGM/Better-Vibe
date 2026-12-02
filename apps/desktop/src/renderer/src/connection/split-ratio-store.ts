/**
 * The split view's column ratio (V7): the share of the conversation area the LEFT
 * column takes while two panes are on screen. A renderer-only, display-only number,
 * exactly like the sidebar's width (`shell/sidebar-width-store.ts`) and the side
 * panel's (`side-panel/panel-width-store.ts`) — pure UI chrome, so it lives in
 * localStorage alone: no IPC, no main, no persistence store. Per-window, not
 * per-Workspace: the split is one layout, and a project does not get its own.
 *
 * The ratio is always CLAMPED to [MIN_SPLIT_RATIO, MAX_SPLIT_RATIO] so neither column
 * can be dragged to nothing — a quarter of the width is the narrowest a transcript and
 * its composer still wrap sanely in — and a corrupt/out-of-range stored value (or a
 * drag past the bounds, or a keystroke at an edge) can never wedge the layout. A
 * missing/NaN/non-finite value falls back to DEFAULT_SPLIT_RATIO, which is also what a
 * double-click on the seam restores.
 *
 * The storage seam is INJECTED so tests pass a fake and render code passes
 * `window.localStorage`; every path tolerates an unavailable/throwing/corrupt store and
 * falls back to the default so a blocked store never traps the split at a bad ratio.
 */

/** Leftmost the seam may be dragged, as a share of the width (a quarter). */
export const MIN_SPLIT_RATIO = 0.25
/** Rightmost the seam may be dragged, as a share of the width (three quarters). */
export const MAX_SPLIT_RATIO = 0.75
/** The default (and double-click reset) ratio: the two columns split the width evenly. */
export const DEFAULT_SPLIT_RATIO = 0.5
/** One arrow-key step (2% of the width) — fine enough to line a diff up. */
export const SPLIT_RATIO_STEP = 0.02
/** Shift + arrow: the coarse step (10%), for crossing the range in a few presses. */
export const SPLIT_RATIO_COARSE_STEP = 0.1

/** The single localStorage key holding the split view's column ratio. */
export const SPLIT_RATIO_STORAGE_KEY = 'vibe-mistro:split-ratio:v1'

/** The slice of the Web Storage API we depend on — `window.localStorage` satisfies it. */
export interface SplitRatioStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/**
 * Clamp a ratio to [MIN, MAX]. A NaN/non-finite input (e.g. a corrupt parse) falls back
 * to {@link DEFAULT_SPLIT_RATIO}. Pure — the single source of truth for "a valid ratio".
 */
export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return DEFAULT_SPLIT_RATIO
  if (ratio < MIN_SPLIT_RATIO) return MIN_SPLIT_RATIO
  if (ratio > MAX_SPLIT_RATIO) return MAX_SPLIT_RATIO
  return ratio
}

/**
 * The ratio a pointer drag asks for: the column's share moved by `deltaX` px across a
 * `width` px container, clamped. A zero/invalid container width (a collapsed window
 * mid-drag) leaves the ratio where it was rather than dividing by it. Pure.
 */
export function splitRatioForDrag(startRatio: number, deltaX: number, width: number): number {
  if (!Number.isFinite(width) || width <= 0) return clampSplitRatio(startRatio)
  return clampSplitRatio(startRatio + deltaX / width)
}

/**
 * The ratio a key press asks for, or null when the key is not the seam's business
 * (the WAI-ARIA window-splitter pattern): Left/Right move by a step — the coarse step
 * with Shift — while Home/End jump to the bounds. Enter resets to the default. Pure, so
 * the divider's handler stays a two-line call and the arithmetic is unit-tested.
 */
export function splitRatioForKey(key: string, ratio: number, coarse = false): number | null {
  const step = coarse ? SPLIT_RATIO_COARSE_STEP : SPLIT_RATIO_STEP
  switch (key) {
    case 'ArrowLeft':
      return clampSplitRatio(ratio - step)
    case 'ArrowRight':
      return clampSplitRatio(ratio + step)
    case 'Home':
      return MIN_SPLIT_RATIO
    case 'End':
      return MAX_SPLIT_RATIO
    case 'Enter':
      return DEFAULT_SPLIT_RATIO
    default:
      return null
  }
}

/**
 * The persisted (clamped) ratio, or {@link DEFAULT_SPLIT_RATIO} when
 * absent/unknown/unavailable. Never throws — a blocked/throwing/corrupt store must not
 * trap the split at a bad ratio.
 */
export function getSplitRatio(storage: SplitRatioStorage | null | undefined): number {
  if (!storage) return DEFAULT_SPLIT_RATIO
  try {
    const raw = storage.getItem(SPLIT_RATIO_STORAGE_KEY)
    if (!raw) return DEFAULT_SPLIT_RATIO
    return clampSplitRatio(Number(raw))
  } catch {
    return DEFAULT_SPLIT_RATIO
  }
}

/** Persist the ratio (clamped) best-effort; a quota/security exception is swallowed. */
export function setSplitRatio(
  storage: SplitRatioStorage | null | undefined,
  ratio: number,
): void {
  if (!storage) return
  try {
    storage.setItem(SPLIT_RATIO_STORAGE_KEY, String(clampSplitRatio(ratio)))
  } catch {
    // Best-effort: a full/blocked storage must never throw from a resize drag.
  }
}
