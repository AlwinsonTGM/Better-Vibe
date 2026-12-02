import { describe, expect, it } from 'vitest'
import {
  EASE_DOMINANT,
  EASE_SPRING,
  EASE_SPRING_FALLBACK,
  SUBTLE_DURATION_MS,
  commitFinalStyles,
  getSpringEase,
  getSpringTiming,
  hasLinearEasing,
  spring,
  springTokens,
  stagger,
  type MotionTarget,
} from './animate'
import { springLinear } from './springs'

/**
 * The animation helpers: tier mapping, the `off` commit path, slot interrupts, stagger
 * caps. A stub element stands in for the DOM (vitest runs in node), so these assert the
 * exact arguments handed to `Element.animate` — which is the whole contract a zone relies on.
 */

interface RecordedAnimation {
  keyframes: unknown
  options: { duration: number; delay: number; easing: string; fill: string }
  cancelled: boolean
}

function fakeTarget(rect?: { left: number; top: number; width: number; height: number }) {
  const recorded: RecordedAnimation[] = []
  const target = {
    style: {} as CSSStyleDeclaration,
    getBoundingClientRect: () => rect ?? { left: 0, top: 0, width: 10, height: 10 },
    animate(keyframes: unknown, options: RecordedAnimation['options']) {
      const entry: RecordedAnimation = { keyframes, options, cancelled: false }
      recorded.push(entry)
      return {
        cancel: () => {
          entry.cancelled = true
        },
        commitStyles: () => {},
        finished: Promise.resolve(),
      }
    },
  }
  return { target: target as unknown as MotionTarget, recorded }
}

describe('motion easing tokens', () => {
  it('uses the donor curves', () => {
    expect(EASE_DOMINANT).toBe('cubic-bezier(0.16, 1, 0.3, 1)')
    expect(EASE_SPRING).toBe('cubic-bezier(0.34, 1.4, 0.64, 1)')
    expect(EASE_SPRING_FALLBACK).toBe('cubic-bezier(0.22, 1.25, 0.36, 1)')
  })

  it('resolves the same spring for standard and ultra (the donor branches on subtle only)', () => {
    const standard = getSpringTiming('bouncy', 'standard')
    const ultra = getSpringTiming('bouncy', 'ultra')
    expect(ultra.easing).toBe(standard.easing)
    expect(ultra.durationMs).toBe(standard.durationMs)
    expect(ultra.tier).toBe('ultra')
    expect(standard.durationMs).toBe(springLinear({ preset: 'bouncy' }).durationMs)
    expect(standard.easing).toContain('linear(0, ')
  })

  it('collapses to a single frame at off and to 120ms ease-out at subtle', () => {
    expect(getSpringTiming('default', 'off')).toEqual({
      easing: 'steps(1, end)',
      durationMs: 0,
      tier: 'off',
    })
    expect(getSpringTiming('default', 'subtle')).toEqual({
      easing: 'ease-out',
      durationMs: SUBTLE_DURATION_MS,
      tier: 'subtle',
    })
    expect(SUBTLE_DURATION_MS).toBe(120)
  })

  it('defaults to the live tier and gives a CSS-ready pair per preset', () => {
    expect(getSpringEase('default')).toBe(getSpringTiming('default', 'standard').easing)
    const tokens = springTokens('indicator')
    expect(tokens.ease.startsWith('linear(0, ')).toBe(true)
    expect(tokens.duration).toBe(`${springLinear({ preset: 'indicator' }).durationMs}ms`)
  })

  it('assumes linear() support when the engine exposes no CSS object', () => {
    expect(hasLinearEasing()).toBe(true)
  })
})

describe('spring()', () => {
  const keyframes = [
    { opacity: 0, transform: 'translateY(6px)' },
    { opacity: 1, transform: 'translateY(0)' },
  ]

  it('at off: commits the final frame and starts no animation', () => {
    const { target, recorded } = fakeTarget()
    const handle = spring(target, keyframes, { tier: 'off' })
    expect(recorded).toHaveLength(0)
    expect(handle.animation).toBeNull()
    expect(handle.durationMs).toBe(0)
    expect(target.style.opacity).toBe('1')
    expect(target.style.transform).toBe('translateY(0)')
  })

  it('at off: leaves styles untouched when commitFinal is false', () => {
    const { target } = fakeTarget()
    spring(target, keyframes, { tier: 'off', commitFinal: false })
    expect(target.style.opacity).toBeUndefined()
  })

  it('at subtle: 120ms ease-out over the first and last frame only', () => {
    const { target, recorded } = fakeTarget()
    spring(target, [{ opacity: 0 }, { opacity: 0.55 }, { opacity: 1 }], { tier: 'subtle' })
    expect(recorded[0]?.options).toEqual({ duration: 120, delay: 0, easing: 'ease-out', fill: 'none' })
    expect(recorded[0]?.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }])
  })

  it('at standard: the solved spring, its own settle time and fill', () => {
    const { target, recorded } = fakeTarget()
    const solved = springLinear({ preset: 'default' })
    const handle = spring(target, keyframes, { tier: 'standard', fill: 'forwards', delay: 30 })
    expect(recorded[0]?.options).toEqual({
      duration: solved.durationMs,
      delay: 30,
      easing: solved.easing,
      fill: 'forwards',
    })
    expect(handle.durationMs).toBe(solved.durationMs)
    expect(handle.easing).toBe(solved.easing)
  })

  it('honours an explicit duration and a preset override', () => {
    const { target, recorded } = fakeTarget()
    spring(target, keyframes, { tier: 'standard', preset: 'micro', durationMs: 200 })
    expect(recorded[0]?.options.duration).toBe(200)
    expect(recorded[0]?.options.easing).toBe(springLinear({ preset: 'micro' }).easing)
  })

  it('reduced motion is the same as off, whatever tier is asked for', () => {
    const { target, recorded } = fakeTarget()
    spring(target, keyframes, { tier: 'ultra', reducedMotion: true })
    expect(recorded).toHaveLength(0)
    expect(target.style.opacity).toBe('1')
  })

  it('interrupts the previous animation in the same slot only', async () => {
    const { target, recorded } = fakeTarget()
    const first = spring(target, keyframes, { tier: 'standard', slot: 'panel' })
    spring(target, keyframes, { tier: 'standard', slot: 'other' })
    expect(recorded).toHaveLength(2)
    first.cancel()
    expect(recorded[0]?.cancelled).toBe(true)
    expect(recorded[1]?.cancelled).toBe(false)
    await first.finished
  })

  it('is a no-op for a missing element or keyframes', () => {
    expect(spring(null, [{ opacity: 0 }]).animation).toBeNull()
    expect(spring(fakeTarget().target, null).durationMs).toBe(0)
  })

  it('commits styles when the element cannot animate', () => {
    const target = { style: {} as CSSStyleDeclaration } as unknown as MotionTarget
    const handle = spring(target, keyframes, { tier: 'standard' })
    expect(handle.animation).toBeNull()
    expect(target.style.opacity).toBe('1')
  })

  it('writes property-indexed keyframes too', () => {
    const { target } = fakeTarget()
    commitFinalStyles(target, { opacity: [0, 0.5, 1], transform: ['a', 'b'] })
    expect(target.style.opacity).toBe('1')
    expect(target.style.transform).toBe('b')
  })
})

describe('stagger()', () => {
  const frames = [{ opacity: 0 }, { opacity: 1 }]

  function group(count: number) {
    return Array.from({ length: count }, () => fakeTarget())
  }

  it('steps the delay per element at standard', () => {
    const elements = group(3)
    stagger(
      elements.map((element) => element.target),
      frames,
      { tier: 'standard', delayStep: 30, maxDelay: 1000 },
    )
    expect(elements.map((element) => element.recorded[0]?.options.delay)).toEqual([0, 30, 60])
  })

  it('caps the choreography at subtle (16ms a step, 96ms total)', () => {
    const elements = group(8)
    stagger(
      elements.map((element) => element.target),
      frames,
      { tier: 'subtle', delayStep: 30, maxDelay: 1000 },
    )
    expect(elements.map((element) => element.recorded[0]?.options.delay)).toEqual([
      0, 16, 32, 48, 64, 80, 96, 96,
    ])
  })

  it('lets a group ask for the donor’s looser subtle step (20ms)', () => {
    const elements = group(3)
    stagger(
      elements.map((element) => element.target),
      frames,
      { tier: 'subtle', delayStep: 45, subtleStepMs: 20, maxDelay: 1000 },
    )
    expect(elements.map((element) => element.recorded[0]?.options.delay)).toEqual([0, 20, 40])
  })

  it('collapses every delay at off — the group appears at once', () => {
    const elements = group(3)
    const group_ = stagger(
      elements.map((element) => element.target),
      frames,
      { tier: 'off' },
    )
    expect(elements.flatMap((element) => element.recorded)).toHaveLength(0)
    expect(group_.handles).toHaveLength(3)
    expect(elements.every((element) => element.target.style.opacity === '1')).toBe(true)
  })

  it('accepts a keyframe function and cancels the whole group', async () => {
    const elements = group(2)
    const handle = stagger(
      elements.map((element) => element.target),
      (_element, index) => [{ opacity: 0, transform: `translateY(${index * 4}px)` }, { opacity: 1 }],
      { tier: 'standard' },
    )
    expect(elements[1]?.recorded[0]?.keyframes).toEqual([
      { opacity: 0, transform: 'translateY(4px)' },
      { opacity: 1 },
    ])
    handle.cancelAll()
    expect(elements[0]?.recorded[0]?.cancelled).toBe(true)
    await handle.finished
  })
})
