import { describe, expect, it } from 'vitest'
import { PERIODIC_SLOTS, slotAt } from './periodic-table'

/**
 * The table is the donor's compact 90-cell layout, so these are spot checks against
 * the real periodic table: the shape must be right or every tile lands somewhere silly.
 */
describe('periodic table', () => {
  it('has the 90 cells of the compact main table', () => {
    expect(PERIODIC_SLOTS).toHaveLength(90)
  })

  it('places the landmark elements where chemistry puts them', () => {
    expect(slotAt(1, 1)).toMatchObject({ z: 1, symbol: 'H' })
    expect(slotAt(1, 18)).toMatchObject({ z: 2, symbol: 'He' })
    expect(slotAt(2, 14)).toMatchObject({ z: 6, symbol: 'C' })
    expect(slotAt(4, 8)).toMatchObject({ z: 26, symbol: 'Fe' })
    expect(slotAt(7, 18)).toMatchObject({ z: 118, symbol: 'Og' })
  })

  it('collapses the f-block onto its single La/Ac cell and resumes Z after it', () => {
    expect(slotAt(6, 3)).toMatchObject({ z: 57, symbol: 'La' })
    expect(slotAt(6, 4)).toMatchObject({ z: 72, symbol: 'Hf' })
    expect(slotAt(7, 3)).toMatchObject({ z: 89, symbol: 'Ac' })
    expect(slotAt(7, 4)).toMatchObject({ z: 104, symbol: 'Rf' })
  })

  it('has no duplicate coordinate, and leaves the centre well region empty', () => {
    const cells = new Set(PERIODIC_SLOTS.map((slot) => `${slot.row}:${slot.column}`))
    expect(cells.size).toBe(PERIODIC_SLOTS.length)
    // Columns 3–12 of rows 2–3 are the well region; the compact table has no cells there.
    expect(slotAt(2, 5)).toBeNull()
    expect(slotAt(3, 8)).toBeNull()
  })

  it('covers the whole right-hand block the families use (groups 13–18)', () => {
    for (let column = 13; column <= 18; column += 1) {
      expect(slotAt(2, column)).not.toBeNull()
      expect(slotAt(7, column)).not.toBeNull()
    }
  })
})
