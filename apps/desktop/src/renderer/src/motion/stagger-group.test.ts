import { describe, expect, it } from 'vitest'
import { springLinear } from './springs'
import type { MotionKeyframes, MotionTarget } from './animate'
import {
  GROUP_RISE_PX,
  GROUP_ROW_ATTRIBUTE,
  GROUP_SPRING,
  GROUP_STAGGER_MS,
  MAX_GROUP_STAGGER_MS,
  SUBTLE_GROUP_STAGGER_MS,
  clampStaggerMs,
  groupEntranceKeyframes,
  staggerGroup,
  staggerRowsIn,
} from './stagger-group'

/**
 * The row cascade. A stub element stands in for a row (vitest runs in node), so these
 * assert exactly what each row was handed: its delay, its spring, its fill and its
 * keyframes — which is the whole contract the dropdown and the effort panel rely on.
 */

interface RecordedAnimation {
  keyframes: unknown
  options: { duration: number; delay: number; easing: string; fill: string }
}

function fakeRow() {
  const recorded: RecordedAnimation[] = []
  const target = {
    style: {} as CSSStyleDeclaration,
    animate(keyframes: unknown, options: RecordedAnimation['options']) {
      recorded.push({ keyframes, options })
      return { cancel: () => {}, commitStyles: () => {}, finished: Promise.resolve() }
    },
  }
  return { target: target as unknown as MotionTarget, recorded }
}

function rows(count: number) {
  return Array.from({ length: count }, () => fakeRow())
}

function delays(group: ReturnType<typeof rows>): (number | undefined)[] {
  return group.map((row) => row.recorded[0]?.options.delay)
}

describe('the donor’s group parameters', () => {
  it('runs on 360/28 at 45ms a row', () => {
    expect(GROUP_SPRING).toEqual({ stiffness: 360, damping: 28 })
    expect(GROUP_STAGGER_MS).toBe(45)
    expect(SUBTLE_GROUP_STAGGER_MS).toBe(20)
    expect(GROUP_RISE_PX).toBe(4)
    expect(GROUP_ROW_ATTRIBUTE).toBe('data-motion-row')
  })

  it('clamps the step to the donor’s 0–300ms window', () => {
    expect(clampStaggerMs(45)).toBe(45)
    expect(clampStaggerMs(-40)).toBe(0)
    expect(clampStaggerMs(9_000)).toBe(MAX_GROUP_STAGGER_MS)
    expect(clampStaggerMs(Number.NaN)).toBe(GROUP_STAGGER_MS)
  })

  it('rises 4px into the row’s own resting style', () => {
    expect(groupEntranceKeyframes()).toEqual([
      { opacity: 0, transform: 'translateY(4px)' },
      { opacity: 1, transform: 'none' },
    ])
  })
})

describe('staggerGroup()', () => {
  it('steps the rows 45ms apart, backwards-filled so none of them flash in', () => {
    const group = rows(3)
    staggerGroup(
      group.map((row) => row.target),
      { tier: 'standard' },
    )
    expect(delays(group)).toEqual([0, 45, 90])
    for (const row of group) {
      expect(row.recorded[0]?.keyframes).toEqual(groupEntranceKeyframes())
      expect(row.recorded[0]?.options.fill).toBe('backwards')
    }
  })

  it('solves the donor’s 360/28 spring for every row', () => {
    const group = rows(1)
    staggerGroup(
      group.map((row) => row.target),
      { tier: 'standard' },
    )
    const solved = springLinear({ ...GROUP_SPRING })
    expect(group[0]?.recorded[0]?.options.easing).toBe(solved.easing)
    expect(group[0]?.recorded[0]?.options.duration).toBe(solved.durationMs)
  })

  it('honours a custom step, clamped — and the donor’s 320ms total ceiling', () => {
    const group = rows(3)
    staggerGroup(
      group.map((row) => row.target),
      { tier: 'standard', staggerMs: 600 },
    )
    expect(delays(group)).toEqual([0, MAX_GROUP_STAGGER_MS, 320])
  })

  it('caps the step at 20ms and the total at 96ms at subtle', () => {
    const group = rows(6)
    staggerGroup(
      group.map((row) => row.target),
      { tier: 'subtle' },
    )
    expect(delays(group)).toEqual([0, 20, 40, 60, 80, 96])
    // The cheaper algorithm: 120ms ease-out, first and last keyframe only.
    expect(group[0]?.recorded[0]?.options).toMatchObject({ duration: 120, easing: 'ease-out' })
    expect((group[0]?.recorded[0]?.keyframes as MotionKeyframes[]).length).toBe(2)
  })

  it('collapses every delay at off — the group appears at once', () => {
    const group = rows(3)
    const handle = staggerGroup(
      group.map((row) => row.target),
      { tier: 'off' },
    )
    expect(group.flatMap((row) => row.recorded)).toHaveLength(0)
    expect(handle.handles).toHaveLength(3)
    expect(group.every((row) => (row.target.style as { opacity?: string }).opacity === '1')).toBe(true)
  })

  it('collapses under reduced motion whatever tier is asked for', () => {
    const group = rows(3)
    staggerGroup(
      group.map((row) => row.target),
      { tier: 'ultra', reducedMotion: true },
    )
    expect(group.flatMap((row) => row.recorded)).toHaveLength(0)
  })
})

describe('staggerRowsIn()', () => {
  it('cascades exactly the marked rows of the container', () => {
    const group = rows(2)
    const container = {
      querySelectorAll: (selector: string) => {
        expect(selector).toBe('[data-motion-row]')
        return group.map((row) => row.target)
      },
    } as unknown as Element
    const handle = staggerRowsIn(container, { tier: 'standard' })
    expect(handle?.handles).toHaveLength(2)
    expect(delays(group)).toEqual([0, 45])
  })

  it('is null when there is no container or no group', () => {
    expect(staggerRowsIn(null)).toBeNull()
    expect(staggerRowsIn(undefined)).toBeNull()
    const empty = { querySelectorAll: () => [] } as unknown as Element
    expect(staggerRowsIn(empty)).toBeNull()
  })
})
