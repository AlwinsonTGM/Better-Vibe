import { describe, expect, it } from 'vitest'
import { familyOf } from './families'
import { placeModels, sortTiles, type PickerModel } from './placement'
import { isNavKey, nextTileIndex } from './tile-nav'

/**
 * The six models this installer's `vibe-acp` 3.1.5 actually advertises (seen in the
 * live `configOptions[id="model"]` list), so the expectations are about the real set.
 */
const IDS: [string, string][] = [
  ['mistral-large-4-0', 'Mistral Large 4'],
  ['mistral-medium-latest', 'Mistral Medium 3.5'],
  ['zai-glm-5-3', 'GLM 5.3 (Mistral Hosted)'],
  ['zai-glm-5-3-flash', 'GLM 5.3 Flash (Mistral Hosted)'],
  ['zai-glm-5-3-flash-vibe-free', 'GLM 5.3 Flash (Mistral Hosted)'],
  ['deepseek-v4-1-flash-1017', 'DeepSeek V4.1 Flash (Mistral Hosted)'],
]

function model(id: string, name: string, current = false): PickerModel {
  return {
    id,
    name,
    modelMaxWindow: null,
    contextWindow: null,
    windowSource: null,
    aliasOf: null,
    family: familyOf(id, name),
    current,
  }
}

describe('familyOf', () => {
  it('reads the family out of the real model ids', () => {
    expect(familyOf('mistral-large-4-0', 'Mistral Large 4').key).toBe('flagship')
    expect(familyOf('mistral-medium-latest', 'Mistral Medium 3.5').key).toBe('generalist')
    expect(familyOf('deepseek-v4-1-flash-1017', null).key).toBe('fast')
    // The free tier wins over "flash": its constraint is what defines it.
    expect(familyOf('zai-glm-5-3-flash-vibe-free', 'GLM 5.3 Flash').key).toBe('free')
  })

  it('gives an unrecognised model its own group rather than guessing a known one', () => {
    expect(familyOf('some-new-model', 'Some New Model').key).toBe('specialist')
    expect(familyOf('mystery', null).key).toBe('specialist')
  })
})

describe('placeModels', () => {
  const models = IDS.map(([id, name]) => model(id, name))

  it('places one tile per model, on distinct cells', () => {
    const tiles = placeModels(models)
    // Tiles come out family-grouped, so compare as sets — every model gets exactly one.
    expect(new Set(tiles.map((tile) => tile.model.id))).toEqual(new Set(models.map((m) => m.id)))
    expect(tiles).toHaveLength(models.length)
    const cells = new Set(tiles.map((tile) => `${tile.row}:${tile.column}`))
    expect(cells.size).toBe(tiles.length)
  })

  it('stacks a family in its own group column, flagship at carbon', () => {
    const tiles = sortTiles(placeModels(models))
    const flagship = tiles.find((tile) => tile.model.id === 'mistral-large-4-0')
    expect(flagship).toMatchObject({ column: 14, row: 2, symbol: 'C' })
    // The generalist sits one group left, same row.
    expect(tiles.find((tile) => tile.model.id === 'mistral-medium-latest')).toMatchObject({
      column: 13,
      row: 2,
      symbol: 'B',
    })
    // The two GLM flashes stack down the fast column.
    const flashes = tiles.filter((tile) => tile.model.family.key === 'fast')
    expect(flashes.map((tile) => tile.column)).toEqual([16, 16])
    expect(flashes.map((tile) => tile.row)).toEqual([2, 3])
  })

  it('is stable: same input, same grid', () => {
    expect(placeModels(models)).toEqual(placeModels(models))
  })

  it('spills into a neighbouring group instead of colliding past six in a family', () => {
    const many = Array.from({ length: 8 }, (_, i) => model(`flash-${i}`, `Flash ${i}`))
    const tiles = placeModels(many)
    expect(tiles).toHaveLength(8)
    expect(new Set(tiles.map((tile) => `${tile.row}:${tile.column}`)).size).toBe(8)
    // First six fill its own column (16), the rest move to another group.
    expect(tiles.slice(0, 6).every((tile) => tile.column === 16)).toBe(true)
    expect(tiles.slice(6).every((tile) => tile.column !== 16)).toBe(true)
  })

  it('drops nothing when the table is full', () => {
    const many = Array.from({ length: 40 }, (_, i) => model(`flash-${i}`, `Flash ${i}`))
    // 6 groups × 6 rows = 36 cells.
    expect(placeModels(many)).toHaveLength(36)
  })
})

describe('nextTileIndex', () => {
  const tiles = sortTiles(placeModels(IDS.map(([id, name]) => model(id, name))))
  const indexOf = (id: string): number => tiles.findIndex((tile) => tile.model.id === id)

  it('moves left/right to the neighbouring group and up/down within a column', () => {
    expect(isNavKey('ArrowLeft')).toBe(true)
    expect(isNavKey('Escape')).toBe(false)
    // B (13,2) → C (14,2)
    expect(nextTileIndex(tiles, indexOf('mistral-medium-latest'), 'ArrowRight')).toBe(
      indexOf('mistral-large-4-0'),
    )
    // and back
    expect(nextTileIndex(tiles, indexOf('mistral-large-4-0'), 'ArrowLeft')).toBe(
      indexOf('mistral-medium-latest'),
    )
    // two flashes stacked in column 16
    expect(nextTileIndex(tiles, indexOf('zai-glm-5-3-flash'), 'ArrowDown')).toBe(
      indexOf('deepseek-v4-1-flash-1017'),
    )
    expect(nextTileIndex(tiles, indexOf('deepseek-v4-1-flash-1017'), 'ArrowUp')).toBe(
      indexOf('zai-glm-5-3-flash'),
    )
  })

  it('holds position when nothing lies that way', () => {
    const last = tiles.length - 1
    expect(nextTileIndex(tiles, last, 'ArrowRight')).toBe(last)
    expect(nextTileIndex(tiles, 0, 'ArrowLeft')).toBe(0)
  })

  it('jumps to the first/last tile for Home/End', () => {
    expect(nextTileIndex(tiles, 3, 'Home')).toBe(0)
    expect(nextTileIndex(tiles, 0, 'End')).toBe(tiles.length - 1)
  })

  it('never returns an out-of-range index for bad input', () => {
    expect(nextTileIndex([], 0, 'ArrowDown')).toBe(0)
    expect(nextTileIndex(tiles, 99, 'ArrowDown')).toBe(99)
  })
})
