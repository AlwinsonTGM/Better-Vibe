/**
 * Types for the vendored Obsidian Prism vial core (`vial-core.js`).
 *
 * The core is plain JS on purpose: it is donor code (GPL-3.0-only, see NOTICE.md) and this
 * declaration is the seam T4 reads. Keep it in sync with the donor's `options`/handle, not
 * with our own preferences — everything Better-Vibe specific lives in `vial-state.ts`.
 */

/** The accent family the donor's palette resolved to. `follow` only survives in `getState`. */
export type VialAccentTone = 'cobalt' | 'amber' | 'iris' | 'mono'

/** What the host knows about the session; read once per frame by the renderer. */
export interface VialHostState {
  /** Light or dark glass. */
  isDark?: boolean
  lightPreset?: string
  accentTone?: VialAccentTone
  /** Donor's two liquid tints; `claude` is the warmer pair. */
  camp?: 'gemini' | 'claude'
  /** Forces the amber "about to compact" tint; defaults to `fill >= 0.85`. */
  critical?: boolean
  /** Consumed fraction of the context window, 0..1. The gauge. */
  fill?: number
  /** Ruler scale: the effective context window in tokens (ACP `usage_update.size`). */
  maxTokens?: number
  hoveredSlice?: number
  /** A turn is in flight: keeps the surface agitated and the pendant dripping. */
  streaming?: boolean
  /** Three small ratio bars inside the tube, donor default `[0.08, 0.27, 0.12]`. */
  ratios?: number[]
}

export interface VialMountOptions {
  /** Initial fill before `getState()` reports one (clamped to the donor's 0.06..0.95). */
  fill?: number
  maxTokens?: number
  streaming?: boolean
  isDark?: boolean
  /**
   * Static fill, no sloshing: the donor snaps the level every frame instead of integrating
   * the height field and the tilt pendulum. Set from `prefers-reduced-motion: reduce`.
   */
  reduceMotion?: boolean
  /**
   * Seam addition. `'2d'` skips WebGL2 entirely, so the canvas2d fallback can be exercised
   * deliberately rather than only when a GL context fails.
   */
  renderer?: 'webgl2' | '2d'
  /**
   * Seam addition. The etched ruler's 9px token numerals are illegible once the tube is
   * displayed much below native size; the tick marks are always drawn.
   */
  showScaleLabels?: boolean
  /** Seam addition, replaces the donor's `data-ag-cs-perf-mode` host ref. */
  perfMode?: 'performance' | 'quality' | 'balanced'
  /** Seam addition, replaces the donor's `window.devicePixelRatio` read. */
  dpr?: number
  /** Read per frame. Returning `null`/`undefined` falls back to the option values above. */
  getState?: () => VialHostState | null | undefined
  /** Called whenever the renderer wants a frame (the host owns the rAF loop). */
  onWake?: () => void
}

/** Physics + renderer readout, for tests and `data-vial-renderer` style instrumentation. */
export interface VialDebugState {
  rendererMode: 'webgl2' | '2d'
  zeroCopy: boolean
  singleCanvas: boolean
  settled: boolean
  settleClock: number
  fill: number
  targetFill: number
  fillError: number
  tiltAngle: number
  tiltVel: number
  waveEnergy: number
  pendantSize: number
  fallingCount: number
  bubbleCount: number
  wetLeft: number
  wetRight: number
  streaming: boolean
}

/**
 * The core does NOT run a frame loop: the host calls `step(dt)` and stops when
 * `isSettled()` says the surface is at rest, then calls `wake()`-paths again on activity.
 */
export interface WaterVialHandle {
  step(dtSec: number): void
  isSettled(): boolean
  /** Manual level (bypasses `getState().fill` until the external fill changes). */
  setLevel(fill: number): void
  /** Splash: the cue tied to prompt sent / streaming start / stream end. */
  agitate(strength?: number): void
  impulse(strength?: number): void
  tilt(angleOrImpulse?: number): void
  setTheme(isDark: boolean): void
  wake(): void
  spawnDroplet(): void
  getDebugState(): VialDebugState
  dispose(): void
}

export declare function mountPhysicalWaterVial(
  canvas: HTMLCanvasElement,
  options?: VialMountOptions,
): WaterVialHandle

/** Nodes in the 1D shallow-water height field. */
export declare const WAVE_NODES: number
export declare const RC_OUT: number
export declare const RC_IN: number
/** Seconds of quiescence before the surface counts as settled. */
export declare const SETTLE_MIN_AGE_SEC: number

export interface WaterVialPhysics {
  waveH: Float32Array
  fallingDrops: unknown[]
  bubbles: unknown[]
  readSnapshotInto(out: Record<string, unknown>): Record<string, unknown>
  setTargetFill(fill: number): void
  snapFillNow(fill: number): void
  setStreaming(on: boolean): void
  injectSlosh(impulse?: number): void
  injectTilt(angleOrImpulse?: number): void
  injectFingerPoke(normX?: number, normY?: number, vx?: number, vy?: number): void
  spawnDropletNow(): void
  getSurfacePixelY(): number
  isSettled(): boolean
  step(dtSec: number): void
  getSnapshot(): Record<string, number | boolean>
}

export declare function createWaterVialPhysics(options?: {
  fill?: number
  streaming?: boolean
}): WaterVialPhysics
