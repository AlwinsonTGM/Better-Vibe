import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_MOTION_TIER,
  MOTION_STORAGE_KEY,
  MOTION_TIERS,
  MOTION_TIER_OPTIONS,
  applyMotionTier,
  getMotionTier,
  isMotionTier,
  motionTierOption,
  parseMotionTier,
  readMotionTier,
  resolveMotionTier,
  setMotionTier,
  startMotionSync,
  subscribeMotionTier,
  writeMotionTier,
  type MotionRoot,
  type MotionStorage,
} from './motion-tier'

/**
 * The motion tier: a renderer-only preference over an injected storage seam, plus the
 * document-root write that turns `off` into "no animation anywhere". The tests cover the
 * default, the tampered/absent/throwing tolerance paths (a corrupt blob must never break a
 * render), the round trip, the reduced-motion resolution order, and the arm/teardown.
 */

function fakeStorage(seed: Record<string, string> = {}): MotionStorage & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed))
  return {
    map,
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

function fakeRoot(): MotionRoot & { dataset: { motion?: string } } {
  return { dataset: {} }
}

describe('motion-tier — storage', () => {
  it('defaults to standard — the tier the app is designed at', () => {
    expect(DEFAULT_MOTION_TIER).toBe('standard')
    expect(readMotionTier(fakeStorage())).toBe('standard')
    expect(MOTION_STORAGE_KEY).toBe('better-vibe:prism-motion:v1')
  })

  it('offers exactly the donor four tiers, in order', () => {
    expect([...MOTION_TIERS]).toEqual(['off', 'subtle', 'standard', 'ultra'])
    expect(MOTION_TIER_OPTIONS.map((option) => option.id)).toEqual([...MOTION_TIERS])
  })

  it('round-trips a chosen tier through the storage key', () => {
    const storage = fakeStorage()
    writeMotionTier(storage, 'ultra')
    expect(storage.map.get(MOTION_STORAGE_KEY)).toBe('ultra')
    expect(readMotionTier(storage)).toBe('ultra')
  })

  it('falls back to the default for a tampered or foreign value', () => {
    for (const raw of ['none', '', 'STANDARD', '{"tier":"off"}', null]) {
      expect(parseMotionTier(raw)).toBe('standard')
    }
  })

  it('survives a storage that throws, in both directions', () => {
    const boom: MotionStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(readMotionTier(boom)).toBe('standard')
    expect(() => writeMotionTier(boom, 'subtle')).not.toThrow()
    spy.mockRestore()
  })

  it('recognises only the four tier ids', () => {
    expect(isMotionTier('off')).toBe(true)
    expect(isMotionTier('subtle')).toBe(true)
    expect(isMotionTier('quiet')).toBe(false)
    expect(isMotionTier(2)).toBe(false)
    expect(motionTierOption('standard').label).toBe('Standard')
  })
})

describe('motion-tier — resolution', () => {
  it('resolves the guard into the tier, so only a resolved off means "no motion"', () => {
    // The honest predicate is `effectiveMotionTier() !== 'off'` (reduced-motion.ts owns
    // the precedence); the tier half alone must never claim motion is allowed.
    expect(resolveMotionTier('off', false)).toBe('off')
    expect(resolveMotionTier('subtle', false)).toBe('subtle')
    expect(resolveMotionTier('standard', false)).toBe('standard')
    expect(resolveMotionTier('ultra', false)).toBe('ultra')
    expect(resolveMotionTier('ultra', true)).toBe('off')
  })

  it('lets reduced motion outrank every stored tier', () => {
    expect(resolveMotionTier('ultra', true)).toBe('off')
    expect(resolveMotionTier('off', false)).toBe('off')
    expect(resolveMotionTier('ultra', false)).toBe('ultra')
    expect(resolveMotionTier('subtle', false)).toBe('subtle')
  })

  it('writes the tier onto the document root — off is the load-bearing value', () => {
    const root = fakeRoot()
    applyMotionTier(root, 'off')
    expect(root.dataset.motion).toBe('off')
    applyMotionTier(root, 'standard')
    expect(root.dataset.motion).toBe('standard')
  })
})

describe('motion-tier — live store', () => {
  beforeEach(() => {
    startMotionSync(fakeStorage({ [MOTION_STORAGE_KEY]: 'standard' }), fakeRoot())()
  })

  it('arms from storage and notifies subscribers on change', () => {
    const root = fakeRoot()
    const stop = startMotionSync(fakeStorage({ [MOTION_STORAGE_KEY]: 'subtle' }), root)
    expect(getMotionTier()).toBe('subtle')
    expect(root.dataset.motion).toBe('subtle')

    const listener = vi.fn()
    const unsubscribe = subscribeMotionTier(listener)
    setMotionTier(fakeStorage(), 'off')
    expect(getMotionTier()).toBe('off')
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    stop()
  })

  it('persists a choice even when it is already the current tier', () => {
    const storage = fakeStorage()
    const stop = startMotionSync(storage, fakeRoot())
    setMotionTier(storage, 'standard')
    expect(storage.map.get(MOTION_STORAGE_KEY)).toBe('standard')
    stop()
  })

  it('arms idempotently — a second arm cannot stack listeners', () => {
    const root = fakeRoot()
    const stop = startMotionSync(fakeStorage({ [MOTION_STORAGE_KEY]: 'off' }), root)
    const second = startMotionSync(fakeStorage({ [MOTION_STORAGE_KEY]: 'ultra' }), root)
    second()
    expect(getMotionTier()).toBe('off')
    stop()
  })
})
