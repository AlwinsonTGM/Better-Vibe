import { describe, it, expect } from 'vitest'
import {
  DEFAULT_SPLIT_RATIO,
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  SPLIT_RATIO_COARSE_STEP,
  SPLIT_RATIO_STEP,
  SPLIT_RATIO_STORAGE_KEY,
  clampSplitRatio,
  getSplitRatio,
  setSplitRatio,
  splitRatioForDrag,
  splitRatioForKey,
  type SplitRatioStorage,
} from './split-ratio-store'

/**
 * The split view's column ratio (V7): the share of the width the LEFT column takes.
 * The module is pure over an injected storage seam, so here we feed it a Map-backed
 * fake — round-trip, clamping, the drag/keyboard arithmetic, and the never-throw
 * tolerance paths a blocked or corrupt store exercises.
 */

/** A Map-backed fake satisfying the injected `SplitRatioStorage` seam. */
function fakeStorage(): SplitRatioStorage & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => {
      map.set(k, v)
    },
  }
}

describe('clampSplitRatio', () => {
  it('keeps an in-range ratio verbatim', () => {
    expect(clampSplitRatio(0.4)).toBe(0.4)
    expect(clampSplitRatio(DEFAULT_SPLIT_RATIO)).toBe(DEFAULT_SPLIT_RATIO)
  })

  it('clamps to the bounds so neither column can be squeezed away', () => {
    expect(clampSplitRatio(0)).toBe(MIN_SPLIT_RATIO)
    expect(clampSplitRatio(1)).toBe(MAX_SPLIT_RATIO)
    expect(clampSplitRatio(-3)).toBe(MIN_SPLIT_RATIO)
  })

  it('falls back to the default for a corrupt parse', () => {
    expect(clampSplitRatio(Number.NaN)).toBe(DEFAULT_SPLIT_RATIO)
    expect(clampSplitRatio(Number.POSITIVE_INFINITY)).toBe(DEFAULT_SPLIT_RATIO)
  })
})

describe('splitRatioForDrag', () => {
  it('moves the share by the pixel delta across the container', () => {
    // 800px wide, +100px is an eighth more of the width.
    expect(splitRatioForDrag(0.5, 100, 800)).toBeCloseTo(0.625)
    expect(splitRatioForDrag(0.5, -100, 800)).toBeCloseTo(0.375)
  })

  it('clamps instead of overshooting at either edge', () => {
    expect(splitRatioForDrag(0.5, -5000, 800)).toBe(MIN_SPLIT_RATIO)
    expect(splitRatioForDrag(0.5, 5000, 800)).toBe(MAX_SPLIT_RATIO)
  })

  it('leaves the ratio alone when the container has no width to divide by', () => {
    expect(splitRatioForDrag(0.4, 50, 0)).toBe(0.4)
    expect(splitRatioForDrag(0.4, 50, Number.NaN)).toBe(0.4)
  })
})

describe('splitRatioForKey', () => {
  it('nudges by one step with the arrow keys', () => {
    expect(splitRatioForKey('ArrowRight', 0.5)).toBeCloseTo(0.5 + SPLIT_RATIO_STEP)
    expect(splitRatioForKey('ArrowLeft', 0.5)).toBeCloseTo(0.5 - SPLIT_RATIO_STEP)
  })

  it('takes the coarse step while Shift is held', () => {
    expect(splitRatioForKey('ArrowRight', 0.5, true)).toBeCloseTo(0.5 + SPLIT_RATIO_COARSE_STEP)
  })

  it('jumps to a bound with Home/End and resets on Enter', () => {
    expect(splitRatioForKey('Home', 0.5)).toBe(MIN_SPLIT_RATIO)
    expect(splitRatioForKey('End', 0.5)).toBe(MAX_SPLIT_RATIO)
    expect(splitRatioForKey('Enter', 0.3)).toBe(DEFAULT_SPLIT_RATIO)
  })

  it('clamps at the bounds rather than walking past them', () => {
    expect(splitRatioForKey('ArrowLeft', MIN_SPLIT_RATIO)).toBe(MIN_SPLIT_RATIO)
    expect(splitRatioForKey('ArrowRight', MAX_SPLIT_RATIO)).toBe(MAX_SPLIT_RATIO)
  })

  it('ignores a key that is not the seam’s business', () => {
    expect(splitRatioForKey('a', 0.5)).toBeNull()
    expect(splitRatioForKey('ArrowUp', 0.5)).toBeNull()
  })
})

describe('getSplitRatio / setSplitRatio', () => {
  it('round-trips through the injected storage', () => {
    const storage = fakeStorage()
    setSplitRatio(storage, 0.6)
    expect(getSplitRatio(storage)).toBe(0.6)
    expect(storage.map.get(SPLIT_RATIO_STORAGE_KEY)).toBe('0.6')
  })

  it('stores the CLAMPED ratio, so a wild drag cannot poison the next mount', () => {
    const storage = fakeStorage()
    setSplitRatio(storage, 5)
    expect(getSplitRatio(storage)).toBe(MAX_SPLIT_RATIO)
  })

  it('falls back to the default when the key is absent or unavailable', () => {
    expect(getSplitRatio(fakeStorage())).toBe(DEFAULT_SPLIT_RATIO)
    expect(getSplitRatio(null)).toBe(DEFAULT_SPLIT_RATIO)
    expect(getSplitRatio(undefined)).toBe(DEFAULT_SPLIT_RATIO)
  })

  it('tolerates a corrupt stored blob', () => {
    const storage = fakeStorage()
    storage.map.set(SPLIT_RATIO_STORAGE_KEY, 'not-a-number')
    expect(getSplitRatio(storage)).toBe(DEFAULT_SPLIT_RATIO)
  })

  it('never throws when the store refuses to read or write', () => {
    const throwing: SplitRatioStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(getSplitRatio(throwing)).toBe(DEFAULT_SPLIT_RATIO)
    expect(() => setSplitRatio(throwing, 0.4)).not.toThrow()
    expect(() => setSplitRatio(null, 0.4)).not.toThrow()
  })
})
