/**
 * Damped-spring solver — the numeric core of the motion layer.
 *
 * Upstream: Obsidian Prism (黑曜棱镜) — https://github.com/RMvdesi/obsidian-prism
 * `motion-engine.js` (`SPRING_PRESETS`, `springLinear`), copied at bf64fdc
 * (v1.0.9-beta.2) — GPL-3.0-only, (C) 2026 RMvdesi. Modified for Better-Vibe:
 * UMD → ESM, typed, no host globals. The physics, the six presets, the clamp
 * ranges and the 40-sample `linear()` emission are VERBATIM — `springs.test.ts`
 * pins them against output captured from the donor file itself. Not an official
 * Obsidian Prism release; change log: docs/licenses/obsidian-prism/.
 *
 * A spring is underdamped when ζ = c / (2√(k·m)) < 1 — it overshoots and settles,
 * which is the whole Prism feel. `springLinear()` solves the ODE in closed form
 * (three branches by ζ) and samples the position curve into a CSS `linear()`
 * easing, so a bounce costs one CSS animation instead of a JS frame loop.
 */

/** The three physical constants of a spring preset. */
export interface SpringPreset {
  stiffness: number
  damping: number
  mass: number
}

/** The donor's six presets, at their donor values. */
export const SPRING_PRESETS = Object.freeze({
  /** Maximum overshoot — big surfaces arriving (panels, sheets). */
  bouncy: Object.freeze({ stiffness: 380, damping: 20, mass: 1 }),
  /** Small and quick — icon and glyph choreography. */
  micro: Object.freeze({ stiffness: 440, damping: 24, mass: 0.85 }),
  /** The everyday spring: menus, chips, cards. */
  default: Object.freeze({ stiffness: 380, damping: 26, mass: 1 }),
  /** Neutral and fast, almost no overshoot — toolbars, toggles. */
  snappy: Object.freeze({ stiffness: 420, damping: 30, mass: 0.9 }),
  /** Long and soft — large geometry, sidebar widths, drawers. */
  gentle: Object.freeze({ stiffness: 260, damping: 26, mass: 1.05 }),
  /** Tiny amplitude — indicator slides, underlines, progress dots. */
  indicator: Object.freeze({ stiffness: 430, damping: 32, mass: 0.9 }),
} satisfies Record<string, SpringPreset>)

export type SpringPresetName = keyof typeof SPRING_PRESETS

/** Preset names in a stable order (CSS token generation and docs rely on it). */
export const SPRING_PRESET_NAMES: readonly SpringPresetName[] = Object.freeze(
  Object.keys(SPRING_PRESETS) as SpringPresetName[],
)

export function isSpringPresetName(value: unknown): value is SpringPresetName {
  return typeof value === 'string' && Object.hasOwn(SPRING_PRESETS, value)
}

/** Everything `springLinear()` accepts — either a preset name or explicit physics. */
export interface SpringSolveOptions {
  preset?: SpringPresetName
  stiffness?: number
  damping?: number
  mass?: number
  /** Initial velocity, in the same units as position/time (donor clamp ±50). */
  velocity?: number
  /** Stop sampling once the curve is within this distance of 1 (donor 0.001). */
  restDelta?: number
  /** …and moving slower than this (donor 0.001). */
  restSpeed?: number
  /** `linear()` control points, donor default 40, clamped to 12–96. */
  sampleCount?: number
}

/** A solved spring: ready-to-use CSS timing plus the raw curve. */
export interface SolvedSpring {
  /** `linear(0, 0.0488, …)` — pass as `animation-timing-function`. */
  easing: string
  /** The settle time the samples were spread over, rounded to milliseconds. */
  durationMs: number
  /** The samples inside `easing`, frozen: 0 at index 0, 1 at the last index. */
  samples: readonly number[]
  /** Position at time `t` seconds — for canvas/WebGL consumers (V4's companions). */
  solveAt: (t: number) => number
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** Donor solve cache: identical springs recur across a whole app's surfaces. */
const CACHE = new Map<string, SolvedSpring>()
const CACHE_LIMIT = 64

/**
 * Solve a spring and emit it as CSS `linear()` easing.
 *
 * Donor numerics exactly: the ODE is solved in closed form, the settle time is
 * the last 1/240 s step still outside `restDelta`/`restSpeed` (bounded 0.08–3.6 s),
 * and `sampleCount` points are sampled across the settle window with four decimals.
 */
export function springLinear(input: SpringPresetName | SpringSolveOptions = {}): SolvedSpring {
  const options: SpringSolveOptions = typeof input === 'string' ? { preset: input } : input
  const preset = options.preset ? SPRING_PRESETS[options.preset] : null

  const stiffness = clamp(Number(options.stiffness ?? preset?.stiffness ?? 380), 20, 3000)
  const damping = clamp(Number(options.damping ?? preset?.damping ?? 26), 1, 400)
  const mass = clamp(Number(options.mass ?? preset?.mass ?? 1), 0.05, 20)
  const velocity = clamp(Number(options.velocity ?? 0), -50, 50)
  const restDelta = clamp(Number(options.restDelta ?? 0.001), 0.0001, 0.05)
  const restSpeed = clamp(Number(options.restSpeed ?? 0.001), 0.0001, 0.05)
  const sampleCount = Math.round(clamp(Number(options.sampleCount ?? 40), 12, 96))

  const key = `${stiffness}|${damping}|${mass}|${velocity}|${restDelta}|${restSpeed}|${sampleCount}`
  const cached = CACHE.get(key)
  if (cached) return cached

  const omega0 = Math.sqrt(stiffness / mass)
  const zeta = damping / (2 * Math.sqrt(stiffness * mass))

  let position: (t: number) => number
  let speed: (t: number) => number

  if (zeta < 1 - 1e-5) {
    // Underdamped: a decaying cosine — the overshoot the presets are tuned for.
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta)
    const b = (velocity - zeta * omega0) / omegaD
    position = (t) =>
      t <= 0 ? 0 : 1 + Math.exp(-zeta * omega0 * t) * (-Math.cos(omegaD * t) + b * Math.sin(omegaD * t))
    speed = (t) => {
      if (t <= 0) return velocity
      const cos = Math.cos(omegaD * t)
      const sin = Math.sin(omegaD * t)
      return (
        Math.exp(-zeta * omega0 * t) * (-zeta * omega0 * (-cos + b * sin) + omegaD * sin + b * omegaD * cos)
      )
    }
  } else if (zeta > 1 + 1e-5) {
    // Overdamped: two real roots, no overshoot however hard you push it.
    const gamma = omega0 * Math.sqrt(zeta * zeta - 1)
    const r1 = -zeta * omega0 + gamma
    const r2 = -zeta * omega0 - gamma
    const c1 = (velocity + r2) / (2 * gamma)
    const c2 = -1 - c1
    position = (t) => (t <= 0 ? 0 : 1 + c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t))
    speed = (t) => (t <= 0 ? velocity : c1 * r1 * Math.exp(r1 * t) + c2 * r2 * Math.exp(r2 * t))
  } else {
    // Critically damped: the fastest settle that does not overshoot.
    const b = velocity - omega0
    position = (t) => (t <= 0 ? 0 : 1 + Math.exp(-omega0 * t) * (-1 + b * t))
    speed = (t) => (t <= 0 ? velocity : Math.exp(-omega0 * t) * (-omega0 * (-1 + b * t) + b))
  }

  const step = 1 / 240
  let settleT = 0.08
  for (let t = step; t <= 3.6; t += step) {
    if (Math.abs(1 - position(t)) > restDelta || Math.abs(speed(t)) > restSpeed) settleT = t
  }

  const seconds = clamp(settleT + step, 0.08, 3.6)
  const samples = new Array<number>(sampleCount)
  samples[0] = 0
  for (let i = 1; i < sampleCount - 1; i += 1) {
    samples[i] = Number(position((i / (sampleCount - 1)) * seconds).toFixed(4))
  }
  samples[sampleCount - 1] = 1

  const solved: SolvedSpring = Object.freeze({
    easing: `linear(${samples.join(', ')})`,
    durationMs: Math.round(seconds * 1000),
    samples: Object.freeze(samples),
    solveAt: position,
  })

  if (CACHE.size >= CACHE_LIMIT) {
    const oldest = CACHE.keys().next()
    if (!oldest.done) CACHE.delete(oldest.value)
  }
  CACHE.set(key, solved)
  return solved
}

/** Test seam: the solve cache is process-wide, so suites reset it between cases. */
export function clearSpringCache(): void {
  CACHE.clear()
}
