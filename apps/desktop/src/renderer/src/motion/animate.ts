/**
 * The motion API other zones animate with: tier-aware spring easing tokens, plus
 * element helpers that run a spring through the Web Animations API.
 *
 * Timings and tier behaviour ported from Obsidian Prism `motion-engine.js`
 * (`spring`, `stagger`, `hasLinearCss`, `resolveTier`) — GPL-3.0-only, (C) 2026 RMvdesi.
 * Modified for Better-Vibe: typed ESM, no host selectors, no icon registry. See
 * docs/licenses/obsidian-prism/.
 *
 * Two ways in, pick by surface:
 *   - CSS: `animation-timing-function: var(--bv-spring-default-ease)` with
 *     `animation-duration: var(--bv-spring-default-duration)` (see motion-tokens.css).
 *     Cheapest — the compositor does the work, and `motion-tokens.css` already zeroes it
 *     at `off`/reduced motion.
 *   - JS: `spring(el, keyframes)` when the target style or the duration is dynamic
 *     (measured geometry, interrupted animations, canvas). It applies the tier and the
 *     reduced-motion veto for you and returns a handle you can cancel.
 */

import { effectiveMotionTier } from './reduced-motion'
import { springLinear, type SpringPresetName, type SpringSolveOptions } from './springs'
import type { MotionTier } from './motion-tier'

/** The donor's dominant easing — entrance and settle for non-spring surfaces. */
export const EASE_DOMINANT = 'cubic-bezier(0.16, 1, 0.3, 1)'

/** The donor's `--ag-ease-spring` — the overshoot curve for CSS-only zones. */
export const EASE_SPRING = 'cubic-bezier(0.34, 1.4, 0.64, 1)'

/** The donor's own fallback when the browser has no `linear()` support. */
export const EASE_SPRING_FALLBACK = 'cubic-bezier(0.22, 1.25, 0.36, 1)'

/** `subtle` collapses every spring to this pair (the donor's numbers). */
export const SUBTLE_DURATION_MS = 120
export const SUBTLE_EASING = 'ease-out'

/** A solved pair for one tier: what to give `animation-timing-function` and its duration. */
export interface SpringTiming {
  easing: string
  durationMs: number
  /** The tier this was resolved at (`off` means "do not animate"). */
  tier: MotionTier
}

/**
 * The easing the tier is allowed to use for a preset. `off` yields `steps(1, end)` so a
 * caller that ignores the tier still lands on the final frame instead of crawling;
 * `subtle` yields `ease-out`; `standard`/`ultra` yield the real `linear()` spring.
 */
export function getSpringEase(preset: SpringPresetName = 'default', tier?: MotionTier): string {
  return getSpringTiming(preset, tier).easing
}

/** `getSpringEase` plus the matching duration — the pair a CSS animation needs. */
export function getSpringTiming(preset: SpringPresetName = 'default', tier?: MotionTier): SpringTiming {
  const resolved = tier ?? effectiveMotionTier()
  if (resolved === 'off') return { easing: 'steps(1, end)', durationMs: 0, tier: resolved }
  if (resolved === 'subtle') {
    return { easing: SUBTLE_EASING, durationMs: SUBTLE_DURATION_MS, tier: resolved }
  }
  const solved = springLinear({ preset })
  return {
    easing: hasLinearEasing() ? solved.easing : EASE_SPRING_FALLBACK,
    durationMs: solved.durationMs,
    tier: resolved,
  }
}

let linearSupport: { api: unknown; supported: boolean } | null = null

/**
 * Does this browser support `linear()` easing? Cached against `CSS` so an upgraded
 * engine is noticed; with no `CSS` object at all (node, a test) we assume support.
 */
export function hasLinearEasing(): boolean {
  try {
    const api = (globalThis as { CSS?: { supports?: (property: string, value: string) => boolean } }).CSS
    if (!api?.supports) return true
    if (linearSupport?.api !== api) {
      linearSupport = { api, supported: Boolean(api.supports('animation-timing-function', 'linear(0, 1)')) }
    }
    return linearSupport.supported
  } catch {
    return true
  }
}

/** A DOM element we can style and animate — `HTMLElement` and `SVGElement` both fit. */
export type MotionTarget = Element & { style: CSSStyleDeclaration }

export type MotionKeyframes = Keyframe[] | PropertyIndexedKeyframes

/** What a started animation returns: cancel it, or await it. */
export interface MotionHandle {
  /** The live `Animation`, or null when nothing was started (tier `off`, no support). */
  animation: Animation | null
  durationMs: number
  easing: string
  /** Resolves once the animation finishes OR is cancelled — never rejects. */
  finished: Promise<void>
  cancel(): void
}

export interface SpringAnimationOptions extends SpringSolveOptions {
  /** Override the resolved tier (tests, and surfaces with their own contract). */
  tier?: MotionTier
  /** Override the reduced-motion veto (tests). */
  reducedMotion?: boolean
  /** Force the duration; the spring's own settle time is used otherwise. */
  durationMs?: number
  delay?: number
  fill?: FillMode
  /** Write the final keyframe's styles at `off`/no-support instead of leaving them off. */
  commitFinal?: boolean
  /** Commit styles and drop the animation when it finishes (use with `fill: 'forwards'`). */
  commitOnFinish?: boolean
  /** Which animation on this element this one interrupts (`default` if omitted). */
  slot?: string
}

const slotsByElement = new WeakMap<Element, Map<string, Animation>>()

function emptyHandle(durationMs = 0, easing = 'linear'): MotionHandle {
  return { animation: null, durationMs, easing, finished: Promise.resolve(), cancel() {} }
}

/** Apply a keyframe set's final values as inline styles — the `off` tier's whole job. */
export function commitFinalStyles(element: MotionTarget, keyframes: MotionKeyframes): void {
  const frames = Array.isArray(keyframes) ? keyframes : null
  const last = frames
    ? frames[frames.length - 1]
    : Object.fromEntries(
        Object.entries(keyframes).map(([property, value]) => [
          property,
          Array.isArray(value) ? value[value.length - 1] : value,
        ]),
      )
  if (!last) return
  for (const [property, value] of Object.entries(last)) {
    if (property === 'offset' || property === 'easing' || property === 'composite' || value == null) continue
    try {
      // Keyframe property names are CSS (camelCase or dashed); the style object takes both.
      ;(element.style as unknown as Record<string, string>)[property] = String(value)
    } catch {
      // A read-only style property is not worth failing the animation for.
    }
  }
}

/**
 * Animate one element with a damped spring.
 *
 * Tier behaviour (donor-exact):
 *   - `off` — no animation; the final keyframe is written inline and `durationMs` is 0;
 *   - `subtle` — `SUBTLE_DURATION_MS` at `ease-out`, and a multi-frame keyframe list is
 *     reduced to its first and last frame;
 *   - `standard` / `ultra` — the solved spring's `linear()` easing over its own settle
 *     time, falling back to `EASE_SPRING_FALLBACK` when the engine lacks `linear()`.
 *
 * Interrupting is per `slot`: starting another animation in the same slot cancels the
 * previous one, which is what keeps a rapid hover/click sequence from stacking.
 */
export function spring(
  element: MotionTarget | null,
  keyframes: MotionKeyframes | null,
  options: SpringAnimationOptions = {},
): MotionHandle {
  if (!element || !keyframes) return emptyHandle()
  const tier = options.reducedMotion ? 'off' : (options.tier ?? effectiveMotionTier())
  const fill = options.fill ?? 'none'
  const commitFinal = options.commitFinal ?? true

  const slots = slotsByElement.get(element) ?? new Map<string, Animation>()
  slotsByElement.set(element, slots)
  const slot = options.slot ?? 'default'
  const previous = slots.get(slot)
  if (previous) {
    try {
      previous.cancel()
    } catch {
      // A finished animation may already be gone.
    }
    slots.delete(slot)
  }

  if (tier === 'off') {
    if (commitFinal) commitFinalStyles(element, keyframes)
    return emptyHandle(0, 'steps(1, end)')
  }

  const subtle = tier === 'subtle'
  const solved = subtle ? null : springLinear(options)
  const durationMs = subtle
    ? SUBTLE_DURATION_MS
    : Math.max(16, Math.round(options.durationMs ?? solved?.durationMs ?? 0))
  const easing = subtle ? SUBTLE_EASING : hasLinearEasing() ? (solved?.easing ?? EASE_SPRING) : EASE_SPRING_FALLBACK
  const frames: MotionKeyframes =
    subtle && Array.isArray(keyframes) && keyframes.length > 2
      ? [keyframes[0] as Keyframe, keyframes[keyframes.length - 1] as Keyframe]
      : keyframes
  const delay = Math.max(0, options.delay ?? 0)

  const animate = (element as Element).animate
  if (typeof animate !== 'function') {
    if (commitFinal) commitFinalStyles(element, frames)
    return emptyHandle(durationMs, easing)
  }

  let animation: Animation | null = null
  try {
    animation = animate.call(element, frames, { duration: durationMs, delay, easing, fill })
  } catch {
    try {
      animation = animate.call(element, frames, {
        duration: Math.min(durationMs, 360),
        delay,
        easing: subtle ? SUBTLE_EASING : EASE_SPRING_FALLBACK,
        fill,
      })
    } catch {
      if (commitFinal) commitFinalStyles(element, frames)
      return emptyHandle(durationMs, easing)
    }
  }

  slots.set(slot, animation)
  const forget = (): void => {
    if (slots.get(slot) === animation) slots.delete(slot)
  }
  const started = animation
  const finished =
    started.finished && typeof started.finished.then === 'function'
      ? started.finished.then(
          () => {
            forget()
            if (options.commitOnFinish && started.commitStyles) {
              try {
                started.commitStyles()
                started.cancel()
              } catch {
                // Committing is a nicety; a cancelled animation has nothing to commit.
              }
            }
          },
          forget,
        )
      : Promise.resolve()

  return {
    animation: started,
    durationMs,
    easing,
    finished,
    cancel() {
      try {
        started.cancel()
      } catch {
        // Already cancelled.
      }
      forget()
    },
  }
}

/** A staggered run of springs over a list of elements. */
export interface StaggerHandle {
  handles: readonly MotionHandle[]
  /** Resolves when every animation has finished or been cancelled. */
  finished: Promise<void>
  cancelAll(): void
}

export interface StaggerOptions extends SpringAnimationOptions {
  /** Delay added per element, in ms (donor default 28, capped at 400). */
  delayStep?: number
  /** Ceiling for the total stagger, in ms (donor default 320, capped at 2000). */
  maxDelay?: number
  /** Delay before the first element starts. */
  initialDelay?: number
  /**
   * The `subtle` tier's ceiling for the per-element step, in ms. The donor has two:
   * 16 in `stagger`, 20 in its `staggerMs`-driven group runs. A group that wants the
   * looser one asks for it; everything else keeps 16.
   */
  subtleStepMs?: number
}

/**
 * Animate a group in sequence. Keyframes may be a function of `(element, index, total)`.
 *
 * At `subtle` the donor tightens the choreography (16ms a step — or `subtleStepMs` — and
 * 96ms total) and at `off` every delay collapses to 0 — the group appears at once instead
 * of cascading.
 */
export function stagger(
  elements: readonly MotionTarget[] | NodeListOf<Element> | MotionTarget,
  keyframes: MotionKeyframes | ((element: Element, index: number, total: number) => MotionKeyframes),
  options: StaggerOptions = {},
): StaggerHandle {
  const list: MotionTarget[] = []
  if (Array.isArray(elements)) {
    list.push(...elements)
  } else if (typeof (elements as MotionTarget).style === 'object') {
    list.push(elements as MotionTarget)
  } else {
    list.push(...Array.from(elements as NodeListOf<Element>).map((node) => node as MotionTarget))
  }

  const tier = options.reducedMotion ? 'off' : (options.tier ?? effectiveMotionTier())
  const rawStep = Math.min(400, Math.max(0, options.delayStep ?? 28))
  const rawMax = Math.min(2000, Math.max(0, options.maxDelay ?? 320))
  const subtleStep = Math.max(0, options.subtleStepMs ?? 16)
  const step = tier === 'off' ? 0 : tier === 'subtle' ? Math.min(rawStep, subtleStep) : rawStep
  const initial = tier === 'off' ? 0 : Math.max(0, options.initialDelay ?? 0)
  const maxDelay = tier === 'off' ? 0 : tier === 'subtle' ? Math.min(rawMax, 96) : rawMax

  const handles = list.map((element, index) =>
    spring(
      element,
      typeof keyframes === 'function' ? keyframes(element, index, list.length) : keyframes,
      {
        stiffness: 360,
        damping: 28,
        ...options,
        tier,
        delay: Math.min(maxDelay, initial + index * step),
        slot: options.slot ?? 'stagger',
      },
    ),
  )

  return {
    handles,
    finished: Promise.all(handles.map((handle) => handle.finished)).then(() => undefined),
    cancelAll() {
      for (const handle of handles) handle.cancel()
    },
  }
}

/** One preset's CSS custom-property pair, for `motion-tokens.css` documentation parity. */
export function springTokens(preset: SpringPresetName): { ease: string; duration: string } {
  const solved = springLinear({ preset })
  return { ease: solved.easing, duration: `${solved.durationMs}ms` }
}
