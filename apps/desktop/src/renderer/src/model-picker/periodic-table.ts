/**
 * The 2D picker's periodic skeleton (T3, ported from obsidian-prism's
 * `vendor/periodic-picker/model-catalog.js`): the main 90-slot table as an
 * 18-column × 7-row grid, with the f-block collapsed onto its single La/Ac cell —
 * the standard "compact" periodic layout, which is what the donor renders.
 *
 * Only the geometry is kept (row, column, symbol, Z). The donor's per-element
 * lore, benchmark matrices, badges and i18n tables are Antigravity-specific and
 * deliberately dropped: here an element slot is just where a model sits.
 *
 * The grid is sparse on purpose. Every slot renders faint (the donor's "blind"
 * cell) so the table reads as a table; the slots holding models light up. All six
 * model families live in groups 13–18, the right-hand block, which is also the
 * only region clear of the centre "well" (columns 3–12, rows 1–4).
 */

/**
 * The 90 cells of the compact table, in period order (left to right, top to bottom).
 * NOT indexed by Z: the 28 f-block elements share the single La/Ac cell, so the list
 * is one symbol per cell while atomic numbers skip 58–71 and 90–103.
 */
const SYMBOLS = [
  'H', 'He',
  'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne',
  'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar',
  'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr',
  'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe',
  'Cs', 'Ba', 'La', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn',
  'Fr', 'Ra', 'Ac', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og',
] as const

/** One period's column order, plus which of them collapses the f-block. */
interface PeriodSpec {
  /** Column numbers, left to right, for this row's cells. */
  columns: number[]
  /** How many elements that column collapses (15 for the La/Ac cell), else 0. */
  fBlockCount: number
}

const PERIODS: PeriodSpec[] = [
  { columns: [1, 18], fBlockCount: 0 },
  { columns: [1, 2, 13, 14, 15, 16, 17, 18], fBlockCount: 0 },
  { columns: [1, 2, 13, 14, 15, 16, 17, 18], fBlockCount: 0 },
  { columns: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], fBlockCount: 0 },
  { columns: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], fBlockCount: 0 },
  { columns: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], fBlockCount: 15 },
  { columns: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], fBlockCount: 15 },
]

/** One cell of the table. `row` is 1-based (period), `column` 1-based (group). */
export interface PeriodicSlot {
  z: number
  symbol: string
  row: number
  column: number
}

/** The 90 main-table slots, in period order. */
export const PERIODIC_SLOTS: PeriodicSlot[] = buildSlots()

function buildSlots(): PeriodicSlot[] {
  const slots: PeriodicSlot[] = []
  // `SYMBOLS` is the 90 CELLS in period order, so it advances once per column while
  // Z jumps over the 15 collapsed elements of the La/Ac cell.
  let symbolIndex = 0
  let z = 1
  PERIODS.forEach((period, index) => {
    const row = index + 1
    for (const column of period.columns) {
      const symbol = SYMBOLS[symbolIndex]
      symbolIndex += 1
      if (symbol) slots.push({ z, symbol, row, column })
      z += period.fBlockCount > 0 && column === 3 ? period.fBlockCount : 1
    }
  })
  return slots
}

/** The slot at a grid coordinate, or null for an empty cell. */
export function slotAt(row: number, column: number): PeriodicSlot | null {
  return PERIODIC_SLOTS.find((slot) => slot.row === row && slot.column === column) ?? null
}

/** Grid geometry, shared with the styles that size it. */
export const PERIODIC_COLUMNS = 18
export const PERIODIC_ROWS = 7

/**
 * The right-hand block the model families occupy (groups 13–18). Rows start at 2
 * because period 1 holds only H and He; the centre well covers columns 3–12, rows
 * 1–4, so nothing here can collide with it.
 */
export const FAMILY_COLUMNS: readonly number[] = [13, 14, 15, 16, 17, 18]
export const FIRST_FAMILY_ROW = 2
export const LAST_FAMILY_ROW = PERIODIC_ROWS
