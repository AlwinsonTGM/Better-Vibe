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
