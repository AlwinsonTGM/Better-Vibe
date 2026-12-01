/**
 * Keyboard movement for the model dropdown's listbox (V2). PURE index math, so the
 * behaviour is testable without a DOM: the component owns focus, this owns where the
 * cursor lands.
 *
 * A list, not a grid: `ArrowDown`/`ArrowUp` step one row, `Home`/`End` jump to the
 * ends. Movement is clamped rather than wrapped — a dropdown of six models that wraps
 * from the last row to the first reads as a bug, and the panel is short enough that
 * the ends are always visible. Enter/Space are not handled here: every row is a real
 * `<button role="option">`, so the platform already activates the focused one.
 */

export type DropdownNavKey = 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'

const NAV_KEYS: readonly string[] = ['ArrowDown', 'ArrowUp', 'Home', 'End']

/** Is this a key the listbox consumes (and must `preventDefault` for)? */
export function isNavKey(key: string): key is DropdownNavKey {
  return NAV_KEYS.includes(key)
}

/**
 * The index the cursor moves to. `current` is the focused row (-1 when nothing is
 * focused yet: Down and Home land on the first row, Up and End on the last — the
 * convention a fresh listbox open follows). Returns -1 for an empty list.
 */
export function nextIndex(current: number, key: string, count: number): number {
  if (count <= 0) return -1
  const last = count - 1
  const from = current < 0 ? -1 : Math.min(current, last)
  switch (key) {
    case 'ArrowDown':
      return from < 0 ? 0 : Math.min(from + 1, last)
    case 'ArrowUp':
      return from < 0 ? last : Math.max(from - 1, 0)
    case 'Home':
      return 0
    case 'End':
      return last
    default:
      return Math.max(from, 0)
  }
}
