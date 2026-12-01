import type { PickerTile } from './placement'

/**
 * Keyboard navigation across the 2D grid (T3). The grid is a sparse periodic table,
 * so "the next tile" is geometric, not DOM order: each arrow moves to the nearest lit
 * tile in the neighbouring COLUMN (left/right) or ROW (up/down) of the same region,
 * which is how a reader expects an element table to behave once cells are missing.
 *
 * Pure and index-based so the component only owns focus, not the search.
 */

/** The arrow keys this handles, plus the reading-order jumps. */
export type NavKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'

/** Is this a key `nextTileIndex` handles? */
export function isNavKey(key: string): key is NavKey {
  return (
    key === 'ArrowLeft' ||
    key === 'ArrowRight' ||
    key === 'ArrowUp' ||
    key === 'ArrowDown' ||
    key === 'Home' ||
    key === 'End'
  )
}

/**
 * The index to focus after `key`, or the current index when nothing lies that way
 * (so the focus never leaves the grid). `tiles` must be in reading order.
 */
export function nextTileIndex(tiles: PickerTile[], current: number, key: string): number {
  if (tiles.length === 0 || current < 0 || current >= tiles.length) return current
  const from = tiles[current]
  if (key === 'Home') return 0
  if (key === 'End') return tiles.length - 1

  let best = current
  let bestDistance = Number.POSITIVE_INFINITY
  for (let index = 0; index < tiles.length; index += 1) {
    if (index === current) continue
    const tile = tiles[index]
    let distance: number
    switch (key) {
      case 'ArrowLeft':
        if (tile.column >= from.column) continue
        // Prefer the closest column, then the closest row in it.
        distance = (from.column - tile.column) * 100 + Math.abs(tile.row - from.row)
        break
      case 'ArrowRight':
        if (tile.column <= from.column) continue
        distance = (tile.column - from.column) * 100 + Math.abs(tile.row - from.row)
        break
      case 'ArrowUp':
        if (tile.row >= from.row) continue
        distance = (from.row - tile.row) * 100 + Math.abs(tile.column - from.column)
        break
      case 'ArrowDown':
        if (tile.row <= from.row) continue
        distance = (tile.row - from.row) * 100 + Math.abs(tile.column - from.column)
        break
      default:
        return current
    }
    if (distance < bestDistance) {
      bestDistance = distance
      best = index
    }
  }
  return best
}
