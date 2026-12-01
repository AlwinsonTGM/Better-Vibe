import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SPECIES_ORDER } from './pixel-art'
import {
  COMPANION_SPECIES_STORAGE_KEY,
  DEFAULT_SPECIES,
  SPECIES_OPTIONS,
  getCompanionSpecies,
  isSpeciesId,
  parseSpecies,
  readSpecies,
  setCompanionSpecies,
  speciesLabel,
  speciesOption,
  subscribeCompanionSpecies,
  type CompanionStorage,
} from './companions-store'

/**
 * The companion species choice: renderer-only display state over an injected storage seam.
 * The tests cover the whale default, the tampered/absent/throwing tolerance paths (a corrupt
 * blob must never break a render), the live round trip the settings control relies on, and
 * that the switcher offers every species the rig can draw.
 */

function fakeStorage(seed: Record<string, string> = {}): CompanionStorage & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed))
  return {
    map,
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

beforeEach(() => {
  // The live value is module state (as with the palette family); reset it per test.
  setCompanionSpecies(fakeStorage(), DEFAULT_SPECIES)
})

describe('companions-store', () => {
  it('defaults to the whale — the DeepSeek mascot this stack already references', () => {
    expect(DEFAULT_SPECIES).toBe('whale')
    expect(readSpecies(fakeStorage())).toBe('whale')
    expect(COMPANION_SPECIES_STORAGE_KEY).toBe('better-vibe:companion-species:v1')
  })

  it('accepts only the four drawn species', () => {
    for (const species of SPECIES_ORDER) expect(isSpeciesId(species)).toBe(true)
    for (const bad of ['dog', '', null, undefined, 7, 'Whale']) expect(isSpeciesId(bad)).toBe(false)
    expect(parseSpecies('dragon')).toBe('dragon')
    expect(parseSpecies('"dragon"')).toBe('whale')
    expect(parseSpecies(null)).toBe('whale')
  })

  it('never throws out of a read or a write', () => {
    const hostile: CompanionStorage = {
      getItem: () => {
        throw new Error('security')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(readSpecies(hostile)).toBe('whale')
    expect(() => setCompanionSpecies(hostile, 'cat')).not.toThrow()
    expect(error).toHaveBeenCalledTimes(2)
    error.mockRestore()
    // The live value still moved, so a failed write cannot wedge the switcher.
    expect(getCompanionSpecies()).toBe('cat')
  })

  it('persists the choice and repaints subscribers live', () => {
    const storage = fakeStorage()
    const seen: string[] = []
    const unsubscribe = subscribeCompanionSpecies(() => seen.push(getCompanionSpecies()))

    setCompanionSpecies(storage, 'cat')
    expect(storage.map.get(COMPANION_SPECIES_STORAGE_KEY)).toBe('cat')
    expect(getCompanionSpecies()).toBe('cat')

    unsubscribe()
    setCompanionSpecies(storage, 'dragon')
    // One notification per switch, and none after unsubscribing.
    expect(seen).toEqual(['cat'])
    expect(getCompanionSpecies()).toBe('dragon')
  })

  it('offers every drawn species, each with its own label and caption', () => {
    expect(SPECIES_OPTIONS.map((option) => option.id)).toEqual([...SPECIES_ORDER])
    expect(new Set(SPECIES_OPTIONS.map((option) => option.label)).size).toBe(SPECIES_ORDER.length)
    for (const option of SPECIES_OPTIONS) {
      expect(option.character.length).toBeGreaterThan(10)
      expect(speciesOption(option.id)).toBe(option)
    }
    expect(speciesLabel('whale')).toBe('DeepSeek Whale')
  })
})
