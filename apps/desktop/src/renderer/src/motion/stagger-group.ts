/**
 * Staggered group entrances — the donor's row cascade, applied to a real list.
 *
 * Upstream: Obsidian Prism `motion-engine.js` (`stagger`'s group spring, and the
 * `staggerMs` parameter set its `drawStroke`/icon runs use) — GPL-3.0-only,
 * (C) 2026 RMvdesi. Modified for Better-Vibe: typed ESM, one row-entrance keyframe set
 * instead of a selector-driven call, and the container/row seam is this app's
 * `[data-motion-row]` attribute rather than a host class. See
 * docs/licenses/obsidian-prism/.
 *
 * A group entrance LAYERS INSIDE the surface's own arrival: the popup already runs
 * `.bv-panel-enter` (opacity + lift on the whole panel), so the rows only need to follow
 * it — a 4px rise and a fade, 45ms apart, on the donor's 360/28 spring. Nothing here
 * decides the tier: `stagger()` asks the guard, `subtle` caps the step, `off` collapses
 * every delay to zero.
 */

import { stagger, type MotionKeyframes, type MotionTarget, type StaggerHandle } from './animate'
import type { MotionTier } from './motion-tier'

/** The donor's group spring — softer than a press, stiffer than a layout move. */
export const GROUP_SPRING = Object.freeze({ stiffness: 360, damping: 28 })

/** The donor's row step, in ms, and its ceiling. */
export const GROUP_STAGGER_MS = 45
export const MAX_GROUP_STAGGER_MS = 300

/** `subtle` caps the step here (the donor's own `staggerMs` clamp), and 96ms in total. */
export const SUBTLE_GROUP_STAGGER_MS = 20

/** How far a row rises into place, in px — inside the panel's own 6px lift. */
export const GROUP_RISE_PX = 4

/** The attribute a row carries to join its group's cascade (no per-row wiring). */
export const GROUP_ROW_ATTRIBUTE = 'data-motion-row'

/** `staggerMs` is clamped to the donor's 0–300ms window. */
export function clampStaggerMs(value: number): number {
  if (!Number.isFinite(value)) return GROUP_STAGGER_MS
  return Math.min(MAX_GROUP_STAGGER_MS, Math.max(0, value))
}

/** The rows' entrance: a short rise and a fade, both settling on the row's own styles. */
export function groupEntranceKeyframes(): MotionKeyframes {
  return [
    { opacity: 0, transform: `translateY(${GROUP_RISE_PX}px)` },
    { opacity: 1, transform: 'none' },
  ]
}

export interface GroupStaggerOptions {
  /** Delay per row, in ms (donor 45, clamped 0–300). */
  staggerMs?: number
  /** Which animation on each row this one interrupts (`group-entrance` by default). */
  slot?: string
  /** Override the resolved tier (tests). */
  tier?: MotionTier
  /** Override the reduced-motion veto (tests). */
  reducedMotion?: boolean
}

/**
 * Cascade a group of rows into place.
 *
 * `fill: 'backwards'` is the load-bearing option: it applies the first (invisible)
 * keyframe during each row's delay, so a cascading list does not flash in fully drawn
 * and then re-fade. The last keyframe is the row's natural style, so nothing has to be
 * committed or cleaned up afterwards.
 */
export function staggerGroup(
  elements: readonly MotionTarget[] | NodeListOf<Element>,
  options: GroupStaggerOptions = {},
): StaggerHandle {
  return stagger(elements, groupEntranceKeyframes(), {
    ...GROUP_SPRING,
    delayStep: clampStaggerMs(options.staggerMs ?? GROUP_STAGGER_MS),
    subtleStepMs: SUBTLE_GROUP_STAGGER_MS,
    fill: 'backwards',
    slot: options.slot ?? 'group-entrance',
    tier: options.tier,
    reducedMotion: options.reducedMotion,
  })
}

/** Cascade every `[data-motion-row]` inside `container`. Null when there is no group. */
export function staggerRowsIn(
  container: Element | null | undefined,
  options: GroupStaggerOptions = {},
): StaggerHandle | null {
  if (!container) return null
  const rows = Array.from(container.querySelectorAll(`[${GROUP_ROW_ATTRIBUTE}]`)).map(
    (row) => row as MotionTarget,
  )
  if (rows.length === 0) return null
  return staggerGroup(rows, options)
}
