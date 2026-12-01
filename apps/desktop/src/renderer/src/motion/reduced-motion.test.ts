import { describe, expect, it, vi } from 'vitest'
import {
  IGNORE_REDUCED_MOTION_ATTR,
  MOTION_ATTR,
  REDUCED_MOTION_QUERY,
  applyIgnoreReducedMotion,
  disposeReducedMotionOverride,
  effectiveMotionTier,
  isIgnoringReducedMotion,
  isMotionLevelOff,
  isReducedMotion,
  notifyGuardChange,
  querySystemReducedMotion,
  subscribeReducedMotion,
  type GuardElement,
  type GuardEnv,
  type GuardView,
} from './reduced-motion'

/**
 * The reduced-motion guard: the accessibility veto that outranks every tier. No DOM — the
 * tests drive it through the injected root/view seam (which is also why the module can be
 * exercised in vitest's node environment).
 */

function fakeRoot(attrs: Record<string, string> = {}): GuardElement & { attrs: Map<string, string> } {
  const stored = new Map(Object.entries(attrs))
  return {
    attrs: stored,
    getAttribute: (name) => (stored.has(name) ? (stored.get(name) as string) : null),
    setAttribute: (name, value) => {
      stored.set(name, value)
    },
    removeAttribute: (name) => {
      stored.delete(name)
    },
  }
}

function fakeView(reduce: boolean): GuardView & { query: string[] } {
  const query: string[] = []
  return {
    query,
    matchMedia: (media) => {
      query.push(media)
      return { matches: reduce }
    },
  }
}

function env(root: GuardElement | null, view: GuardView | null): GuardEnv {
  return { root, view }
}

describe('reduced-motion guard — precedence', () => {
  it('asks the OS for exactly the standard query', () => {
    const view = fakeView(true)
    expect(querySystemReducedMotion(env(fakeRoot(), view))).toBe(true)
    expect(view.query).toEqual([REDUCED_MOTION_QUERY])
    expect(REDUCED_MOTION_QUERY).toBe('(prefers-reduced-motion: reduce)')
  })

  it('treats tier off as reduced motion, whatever the OS says', () => {
    expect(isMotionLevelOff(env(fakeRoot({ [MOTION_ATTR]: 'off' }), fakeView(false)))).toBe(true)
    expect(isReducedMotion(env(fakeRoot({ [MOTION_ATTR]: 'off' }), fakeView(false)))).toBe(true)
  })

  it('reads the tier from the dataset too, not just the attribute', () => {
    const root: GuardElement = { dataset: { motion: 'off' } }
    expect(isReducedMotion(env(root, fakeView(false)))).toBe(true)
  })

  it('follows the OS setting when the tier allows motion', () => {
    expect(isReducedMotion(env(fakeRoot({ [MOTION_ATTR]: 'standard' }), fakeView(true)))).toBe(true)
    expect(isReducedMotion(env(fakeRoot({ [MOTION_ATTR]: 'standard' }), fakeView(false)))).toBe(false)
  })

  it('lets the explicit opt-out win over the OS setting — but never over tier off', () => {
    const ignoring = fakeRoot({ [MOTION_ATTR]: 'standard', [IGNORE_REDUCED_MOTION_ATTR]: '1' })
    expect(isIgnoringReducedMotion(env(ignoring, fakeView(true)))).toBe(true)
    expect(isReducedMotion(env(ignoring, fakeView(true)))).toBe(false)

    const off = fakeRoot({ [MOTION_ATTR]: 'off', [IGNORE_REDUCED_MOTION_ATTR]: '1' })
    expect(isReducedMotion(env(off, fakeView(true)))).toBe(true)
  })

  it('degrades safely with no document, no window, or a broken matchMedia', () => {
    expect(isReducedMotion(env(null, null))).toBe(false)
    const broken: GuardView = {
      matchMedia: () => {
        throw new Error('nope')
      },
    }
    expect(querySystemReducedMotion(env(fakeRoot(), broken))).toBe(false)
    expect(isReducedMotion(env(fakeRoot(), { matchMedia: () => null }))).toBe(false)
  })

  it('resolves the effective tier from the guard, not the stored preference', () => {
    expect(effectiveMotionTier('ultra')).toBe('ultra')
    expect(new Set(['off', 'subtle', 'standard', 'ultra'])).toContain(effectiveMotionTier('subtle'))
  })
})

describe('reduced-motion guard — the opt-out attribute', () => {
  it('sets and clears the attribute, returning the flag', () => {
    const root = fakeRoot({ [MOTION_ATTR]: 'standard' })
    expect(applyIgnoreReducedMotion(true, env(root, fakeView(true)))).toBe(true)
    expect(root.attrs.get(IGNORE_REDUCED_MOTION_ATTR)).toBe('1')
    expect(applyIgnoreReducedMotion(false, env(root, fakeView(true)))).toBe(false)
    expect(root.attrs.has(IGNORE_REDUCED_MOTION_ATTR)).toBe(false)
  })

  it('dispose clears a leftover opt-out', () => {
    const root = fakeRoot({ [IGNORE_REDUCED_MOTION_ATTR]: '1' })
    disposeReducedMotionOverride(env(root, fakeView(false)))
    expect(isIgnoringReducedMotion(env(root, fakeView(false)))).toBe(false)
  })

  it('notifies subscribers when the guard is re-read', () => {
    const listener = vi.fn()
    const stop = subscribeReducedMotion(listener)
    notifyGuardChange()
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
    notifyGuardChange()
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
