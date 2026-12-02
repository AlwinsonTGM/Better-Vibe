/**
 * "Did the vial actually get a drawing surface?" (B1).
 *
 * The donor core (`./vial-core.js`) degrades quietly: when it cannot get a WebGL2
 * context it falls back to canvas2d, and when it cannot get THAT either it keeps its
 * handle working — `step()` simply draws nothing, `getDebugState().rendererMode` still
 * says `'2d'`, and the host is left with a transparent-to-white `<canvas>` occupying
 * 60x137 px above the composer. That was the bug in the v2 screenshot: an unpainted
 * white box, no error, no signal.
 *
 * So the host does not trust `rendererMode` alone. This module turns what is observable
 * at mount time into one word — `webgl2`, `2d` or `unavailable` — and `Vial.tsx` renders
 * an etched-glass placeholder for the last one instead of a bare canvas.
 *
 * The classification is one-shot per ATTEMPT (B1), which is what P2/#22 builds on: a lost
 * WebGL context is not re-probed on its own, so the placeholder carries an explicit retry
 * control whose only job is `retryVialMount` — one attempt forward, mount again, and land
 * back in the same honest state if the machine still has nothing to draw with.
 *
 * Everything here is pure except `readSurfaceEvidence`, which only reads two properties
 * off the canvas, so both halves are unit-testable without a browser.
 */

/** What the host can honestly claim about the vial's surface. */
export type VialSurface = 'webgl2' | '2d' | 'unavailable'

/** Why there is no surface, when there is none. */
export type VialFailureReason = 'mount-failed' | 'no-context'

/** The two facts beyond `rendererMode` that separate a working 2d fallback from nothing. */
export interface VialSurfaceEvidence {
  /** What the core reports in `getDebugState().rendererMode`. */
  rendererMode: 'webgl2' | '2d'
  /**
   * `canvas.isConnected`. The core swaps the original canvas node for a fresh one when
   * the GL context is lost and a 2d canvas is obtainable — and it only performs that swap
   * if the replacement really owns a 2d context. A detached canvas therefore means the
   * fallback IS live; the host's ref just points at the retired element.
   */
  canvasConnected: boolean
  /** A 2d context is still reachable on the host's canvas (`getContext('2d')`). */
  canvasHas2d: boolean
}

/**
 * Classify the surface. `rendererMode === 'webgl2'` is self-evident; `'2d'` is only
 * trustworthy when a 2d context exists somewhere the core can draw into.
 */
export function resolveVialSurface(evidence: VialSurfaceEvidence): VialSurface {
  if (evidence.rendererMode === 'webgl2') return 'webgl2'
  return evidence.canvasHas2d || !evidence.canvasConnected ? '2d' : 'unavailable'
}

/** The classification, the reason to surface in `data-vial-failure`, and the core handle. */
export interface VialSurfaceReport<T> {
  surface: VialSurface
  /** `null` when a surface is live. */
  reason: VialFailureReason | null
  /** The mounted core, for the caller to drive — or to dispose when it is unusable. */
  handle: T | null
}

/**
 * Mount the core and classify the result in one step.
 *
 * A throwing mount is never a usable surface, and neither is a mount that produced no
 * evidence — both are reported as failures instead of propagating into React's commit
 * phase. The handle is still returned on those paths so the caller can release it (a half
 * mounted core can hold a GL context), and is `null` only when there was nothing to release.
 */
export function mountVialSurface<T>(
  mount: () => T,
  readEvidence: (mounted: T) => VialSurfaceEvidence | null,
): VialSurfaceReport<T> {
  const failed = (reason: VialFailureReason, handle: T | null): VialSurfaceReport<T> => ({
    surface: 'unavailable',
    reason,
    handle,
  })
  let mounted: T
  try {
    mounted = mount()
  } catch {
    return failed('mount-failed', null)
  }
  if (mounted === null || mounted === undefined) return failed('mount-failed', null)
  let evidence: VialSurfaceEvidence | null
  try {
    evidence = readEvidence(mounted)
  } catch {
    return failed('mount-failed', mounted)
  }
  if (evidence === null) return failed('mount-failed', mounted)
  const surface = resolveVialSurface(evidence)
  return {
    surface,
    reason: surface === 'unavailable' ? 'no-context' : null,
    handle: mounted,
  }
}

/** The slice of `HTMLCanvasElement` this module reads. */
type ProbeCanvas = Pick<HTMLCanvasElement, 'isConnected' | 'getContext'>

/** Does a 2d context still answer here? A `getContext` that throws means no. */
function probe2d(canvas: ProbeCanvas, getContext2d: (canvas: ProbeCanvas) => unknown): boolean {
  try {
    return Boolean(getContext2d(canvas))
  } catch {
    return false
  }
}

/** Probe the host canvas for what `resolveVialSurface` needs. Never throws. */
export function readSurfaceEvidence(
  canvas: ProbeCanvas,
  rendererMode: 'webgl2' | '2d',
  getContext2d: (canvas: ProbeCanvas) => unknown = (target) => target.getContext('2d'),
): VialSurfaceEvidence {
  return {
    rendererMode,
    canvasConnected: canvas.isConnected !== false,
    canvasHas2d: probe2d(canvas, getContext2d),
  }
}

/**
 * One mount attempt's life (B1 + P2/#22).
 *
 * B1 classifies a mount ONCE and the result is sticky, which is right (nothing should
 * re-probe the GPU behind the user's back) and was also a dead end: a WebGL context lost
 * mid-session left the vial in `unavailable` for the rest of that session, with no way
 * back short of a reload. So the one-shot result is *state*, and `retryVialMount` is its
 * one explicit reset.
 */
export interface VialMountState {
  /** 0 for the first mount, +1 per retry. Part of the canvas key, so a retry gets a fresh node. */
  attempt: number
  /** What this attempt classified, or `null` while it is still mounting. */
  surface: VialSurface | null
  /** Why the last attempt had no surface; only rendered when `surface` is 'unavailable'. */
  failure: VialFailureReason
}

/** The first mount, before anything has been classified. */
export const VIAL_FIRST_MOUNT: VialMountState = {
  attempt: 0,
  surface: null,
  failure: 'no-context',
}

/** What one mount attempt reported (the part of `VialSurfaceReport` the state needs). */
export interface VialMountOutcome {
  surface: VialSurface
  /** `null` when a surface is live. */
  reason: VialFailureReason | null
}

/** Record an attempt's classification, keeping the attempt it belongs to. */
export function settleVialMount(state: VialMountState, outcome: VialMountOutcome): VialMountState {
  return {
    attempt: state.attempt,
    surface: outcome.surface,
    failure: outcome.reason ?? state.failure,
  }
}

/**
 * The reset seam: one attempt forward, back to "mounting". This is the ONLY exit from
 * `unavailable`, and it is deliberately dumb — it cannot know whether the next mount will
 * work, so a retry that fails again simply settles back into the same honest state.
 */
export function retryVialMount(state: VialMountState): VialMountState {
  return { attempt: state.attempt + 1, surface: null, failure: state.failure }
}

/**
 * The identity of the canvas node this attempt mounts onto. A retry — like a motion-tier
 * or width change — must land on a FRESH `<canvas>`: the core cannot re-mount onto a node
 * that already owns a context (it fails in the shader step), which would turn a retry that
 * would have succeeded into a `mount-failed`.
 */
export function vialCanvasKey(
  state: VialMountState,
  { reduceMotion, width }: { reduceMotion: boolean; width: number },
): string {
  return `${reduceMotion ? 'reduced' : 'motion'}-${width}-${state.attempt}`
}
