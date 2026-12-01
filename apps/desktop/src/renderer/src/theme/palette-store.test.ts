import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_PALETTE,
  PALETTES,
  PALETTE_IDS,
  PALETTE_STORAGE_KEY,
  isPaletteId,
  paletteOption,
  paletteQuadrantLabel,
  parsePalette,
  readPalette,
  writePalette,
  type PaletteStorage,
} from './palette-store'

/**
 * The Prism palette store: a renderer-only family choice over an injected storage seam.
 * The tests cover the default, the tampered/absent/throwing tolerance paths (a corrupt
 * blob must never break a render), the round trip, and that the switcher metadata covers
 * all three families at both light and dark.
 */

function fakeStorage(seed: Record<string, string> = {}): PaletteStorage & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed))
  return {
    map,
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

describe('palette-store', () => {
  it('defaults to obsidian — the flagship quadrant, and the first-launch look', () => {
    expect(DEFAULT_PALETTE).toBe('obsidian')
    expect(readPalette(fakeStorage())).toBe('obsidian')
    expect(PALETTE_STORAGE_KEY).toBe('better-vibe:prism-palette:v1')
  })

  it('round-trips a chosen family through the storage key', () => {
    const storage = fakeStorage()
    writePalette(storage, 'warm')
    expect(storage.map.get(PALETTE_STORAGE_KEY)).toBe('warm')
    expect(readPalette(storage)).toBe('warm')
  })

  it('falls back to the default for a tampered or foreign value', () => {
    for (const raw of ['solarized', '', 'OBSIDIAN', '{"palette":"warm"}', null]) {
      expect(parsePalette(raw)).toBe('obsidian')
    }
  })

  it('never throws when storage itself throws', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const broken: PaletteStorage = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    expect(readPalette(broken)).toBe('obsidian')
    expect(() => writePalette(broken, 'titanium')).not.toThrow()
    expect(error).toHaveBeenCalledTimes(2)
    error.mockRestore()
  })

  it('narrows only the three families', () => {
    for (const id of PALETTE_IDS) expect(isPaletteId(id)).toBe(true)
    for (const value of ['grey', 'Obsidian', 42, null, { id: 'warm' }]) expect(isPaletteId(value)).toBe(false)
  })

  it('describes every family at both light and dark', () => {
    expect(PALETTES.map((option) => option.id)).toEqual([...PALETTE_IDS])
    expect(PALETTES.map((option) => paletteQuadrantLabel(option.id, 'dark'))).toEqual([
      'Obsidian Dark',
      'Titanium Indigo',
      'Warm Charcoal',
    ])
    expect(PALETTES.map((option) => paletteQuadrantLabel(option.id, 'light'))).toEqual([
      'Daylight Crystal',
      'Titanium Nebula',
      'Warm Alabaster',
    ])
    for (const option of PALETTES) {
      // The swatches are the donor's own quadrant colours, so they must differ per theme.
      expect(option.dark.canvas).toMatch(/^#[0-9a-f]{6}$/)
      expect(option.light.canvas).toMatch(/^#[0-9a-f]{6}$/)
      expect(option.dark.canvas).not.toBe(option.light.canvas)
    }
    expect(paletteOption('obsidian').dark.canvas).toBe('#0e0e11')
    expect(paletteOption('obsidian').dark.sidebar).toBe('#09090b')
  })
})
