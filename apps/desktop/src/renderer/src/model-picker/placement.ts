import { type ModelFamily } from './families'
import {
  FAMILY_COLUMNS,
  FIRST_FAMILY_ROW,
  LAST_FAMILY_ROW,
  slotAt,
  type PeriodicSlot,
} from './periodic-table'

/**
 * Slot placement (T3): one model per lit cell of the periodic table.
 *
 * The donor placed its models by matching element names in Antigravity's labels, then
 * paginated everything else. Vibe's ids name no elements, so placement here is
 * structural instead — the same visible result (a sparse lit set on a faint table):
 *
 * - COLUMN = family (see `families.ts`), so peers stack.
 * - ROW = rank within the family, flagship first at the top (period 2, carbon's own
 *   row), each lighter sibling one period down. Deterministic: the caller's order,
 *   which is the session's own option order.
 * - A family with more models than rows spills into the neighbouring group's free
 *   cells rather than colliding — a 7th model still gets a tile.
 */

/** A model as the grid sees it: the wire id plus what a tile can caption it with. */
export interface PickerModel {
  /** What `session/set_config_option {configId:'model'}` carries — the option `value`. */
  id: string
  name: string
  /** The catalogue's own `max_context_length`, before the session window caps it. */
  modelMaxWindow: number | null
  /**
   * The window a tile captions: `min(modelMaxWindow, sessionWindow)` when the session
   * has reported one, else `modelMaxWindow`. See `catalog-merge.ts` for the ruling.
   */
  contextWindow: number | null
  /** Where `contextWindow` came from, so the caption can say "max". */
  windowSource: 'session' | 'model-max' | null
  /**
   * The catalogue id, when this option is a secondary name for a model the session also
   * advertises under its canonical id (the `deepseek-flash` / `deepseek-v4-1-flash-1017` pair).
   */
  aliasOf: string | null
  family: ModelFamily
  /** Whether this is the session's current model. */
  current: boolean
}

/** One lit cell: the model, the chemistry it was given, and the grid coordinate. */
export interface PickerTile extends PeriodicSlot {
  model: PickerModel
}

const ROWS: number[] = []
for (let row = FIRST_FAMILY_ROW; row <= LAST_FAMILY_ROW; row += 1) ROWS.push(row)

/** Cell key for the occupancy set. */
function cellKey(row: number, column: number): string {
  return `${row}:${column}`
}

/**
 * Place models onto slots. Pure and order-stable: the same models in the same order
 * always produce the same grid, which is what keeps a re-render from shuffling tiles
 * under the cursor.
 */
export function placeModels(models: PickerModel[]): PickerTile[] {
  const taken = new Set<string>()
  const tiles: PickerTile[] = []

  /** First free cell for a family — its own column first, then the other groups. */
  function reserve(familyColumn: number): PeriodicSlot | null {
    const columns = [familyColumn, ...FAMILY_COLUMNS.filter((column) => column !== familyColumn)]
    for (const column of columns) {
      for (const row of ROWS) {
        if (taken.has(cellKey(row, column))) continue
        const slot = slotAt(row, column)
        if (!slot) continue
        taken.add(cellKey(row, column))
        return slot
      }
    }
    return null
  }

  // Group first, so a family's members occupy consecutive rows even when the session
  // interleaves families in its option list.
  const families = [...new Set(models.map((model) => model.family.column))]
  for (const column of families) {
    for (const model of models.filter((m) => m.family.column === column)) {
      const slot = reserve(column)
      // The table only has FAMILY_COLUMNS × 6 cells; past that a model is still
      // selectable, it just has no tile. Callers keep the full list for the fallback.
      if (slot) tiles.push({ ...slot, model })
    }
  }
  return tiles
}

/** Reading order (column, then row) — the order Home/End and the a11y list follow. */
export function sortTiles(tiles: PickerTile[]): PickerTile[] {
  return [...tiles].sort((a, b) => a.column - b.column || a.row - b.row)
}
