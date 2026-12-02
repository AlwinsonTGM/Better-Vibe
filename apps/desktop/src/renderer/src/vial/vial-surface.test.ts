import { describe, expect, it } from 'vitest'
import {
  VIAL_FIRST_MOUNT,
  mountVialSurface,
  readSurfaceEvidence,
  resolveVialSurface,
  retryVialMount,
  settleVialMount,
  vialCanvasKey,
  type VialMountState,
  type VialSurfaceEvidence,
} from './vial-surface'

/** The slice of `<canvas>` the probe reads, with the 2d context it should report. */
function canvasStub(connected: boolean, ctx: unknown): Parameters<typeof readSurfaceEvidence>[0] {
  return { isConnected: connected, getContext: () => ctx } as unknown as Parameters<
    typeof readSurfaceEvidence
  >[0]
}

const evidence = (over: Partial<VialSurfaceEvidence> = {}): VialSurfaceEvidence => ({
  rendererMode: '2d',
  canvasConnected: true,
  canvasHas2d: true,
  ...over,
})

describe('resolveVialSurface', () => {
  it('trusts a WebGL2 mount as-is (the core only reports it once the program linked)', () => {
    expect(resolveVialSurface(evidence({ rendererMode: 'webgl2' }))).toBe('webgl2')
    // A GL surface needs no 2d context, and the host canvas is still connected.
    expect(resolveVialSurface(evidence({ rendererMode: 'webgl2', canvasHas2d: false }))).toBe('webgl2')
  })

  it('accepts the canvas2d path when the context really exists', () => {
    expect(resolveVialSurface(evidence())).toBe('2d')
    expect(resolveVialSurface(evidence({ canvasHas2d: true, canvasConnected: false }))).toBe('2d')
  })

  it('accepts a swapped canvas: the core only replaces the node when the replacement has 2d', () => {
    // The host's ref points at the retired element, which can no longer hand out a context.
    expect(resolveVialSurface(evidence({ canvasConnected: false, canvasHas2d: false }))).toBe('2d')
  })

  it('calls it unavailable when the core says 2d but nothing can draw (the white box)', () => {
    // This is the v2 screenshot: no GL context, no 2d context, a handle that reports '2d'
    // and steps silently while the bare canvas sits there unpainted.
    expect(resolveVialSurface(evidence({ canvasHas2d: false }))).toBe('unavailable')
  })
})

describe('mountVialSurface', () => {
  it('classifies a throwing mount as unavailable instead of letting it reach React', () => {
    const report = mountVialSurface(
      () => {
        throw new Error('webgl2 and 2d are both blocked here')
      },
      () => evidence(),
    )
    expect(report).toEqual({ surface: 'unavailable', reason: 'mount-failed', handle: null })
  })

  it('classifies a mount that produced no handle as unavailable', () => {
    expect(mountVialSurface<null>(() => null, () => evidence())).toEqual({
      surface: 'unavailable',
      reason: 'mount-failed',
      handle: null,
    })
  })

  it('classifies a mount that produced no evidence as unavailable, keeping the handle to dispose', () => {
    const handle = { dispose: () => {} }
    expect(mountVialSurface(() => handle, () => null)).toEqual({
      surface: 'unavailable',
      reason: 'mount-failed',
      handle,
    })
  })

  it('reports a surviving surface with no failure reason', () => {
    const handle = {}
    expect(mountVialSurface(() => handle, () => evidence({ rendererMode: 'webgl2' }))).toEqual({
      surface: 'webgl2',
      reason: null,
      handle,
    })
    expect(mountVialSurface(() => handle, () => evidence())).toEqual({
      surface: '2d',
      reason: null,
      handle,
    })
  })

  it('separates "degraded to 2d" from "degraded to nothing"', () => {
    expect(mountVialSurface(() => ({}), () => evidence({ canvasHas2d: false }))).toEqual({
      surface: 'unavailable',
      reason: 'no-context',
      handle: {},
    })
  })
})

describe('readSurfaceEvidence', () => {
  it('reads the two facts off the canvas without throwing', () => {
    const ctx = { drawing: true }
    expect(readSurfaceEvidence(canvasStub(true, ctx), '2d')).toEqual({
      rendererMode: '2d',
      canvasConnected: true,
      canvasHas2d: true,
    })
    expect(readSurfaceEvidence(canvasStub(false, null), '2d')).toEqual({
      rendererMode: '2d',
      canvasConnected: false,
      canvasHas2d: false,
    })
  })

  it('treats a getContext that throws as "no 2d context"', () => {
    const canvas = {
      isConnected: true,
      getContext: () => {
        throw new Error('GPU process crashed')
      },
    } as unknown as Parameters<typeof readSurfaceEvidence>[0]
    expect(readSurfaceEvidence(canvas, '2d').canvasHas2d).toBe(false)
  })

  it('treats a missing isConnected as connected (an older DOM shim must not fake a failure)', () => {
    const canvas = { getContext: () => ({}) } as unknown as Parameters<typeof readSurfaceEvidence>[0]
    expect(readSurfaceEvidence(canvas, '2d').canvasConnected).toBe(true)
  })
})

/**
 * P2/#22 — the reset seam. B1's classification is one-shot ON PURPOSE (nothing re-probes
 * the GPU behind the user's back), which used to mean a lost WebGL context stranded the
 * vial in `unavailable` until a reload. The state below is that one-shot result; `retry`
 * is its only exit, and it must not pretend the next attempt will work.
 */
describe('the mount lifecycle (retry seam)', () => {
  const failed: VialMountState = settleVialMount(VIAL_FIRST_MOUNT, {
    surface: 'unavailable',
    reason: 'no-context',
  })

  it('starts on attempt 0, mounting, with nothing classified', () => {
    expect(VIAL_FIRST_MOUNT).toEqual({ attempt: 0, surface: null, failure: 'no-context' })
  })

  it('records what an attempt classified, keeping the attempt it belongs to', () => {
    expect(settleVialMount(VIAL_FIRST_MOUNT, { surface: 'webgl2', reason: null })).toEqual({
      attempt: 0,
      surface: 'webgl2',
      failure: 'no-context',
    })
    expect(failed).toEqual({ attempt: 0, surface: 'unavailable', failure: 'no-context' })
    expect(
      settleVialMount(VIAL_FIRST_MOUNT, { surface: 'unavailable', reason: 'mount-failed' }).failure,
    ).toBe('mount-failed')
  })

  it('moves one attempt forward and back to "mounting" — the only exit from unavailable', () => {
    expect(retryVialMount(failed)).toEqual({ attempt: 1, surface: null, failure: 'no-context' })
    expect(retryVialMount(retryVialMount(failed)).attempt).toBe(2)
    expect(retryVialMount(VIAL_FIRST_MOUNT).attempt).toBe(1)
  })

  it('lands honestly back in the same state when the retry fails again', () => {
    // A machine that still has no drawing surface: the attempt is classified again, gets
    // the same answer, and nothing marks the vial as recovered or as permanently broken.
    const retried = retryVialMount(failed)
    const again = settleVialMount(retried, { surface: 'unavailable', reason: 'no-context' })
    expect(again).toEqual({ attempt: 1, surface: 'unavailable', failure: 'no-context' })
  })

  it('clears a previous failure once a retry really gets a surface', () => {
    const recovered = settleVialMount(retryVialMount(failed), { surface: '2d', reason: null })
    expect(recovered).toEqual({ attempt: 1, surface: '2d', failure: 'no-context' })
  })

  it('gives every attempt its own canvas node (a used node cannot be re-mounted)', () => {
    const first = vialCanvasKey(failed, { reduceMotion: false, width: 60 })
    const retried = vialCanvasKey(retryVialMount(failed), { reduceMotion: false, width: 60 })
    expect(retried).not.toBe(first)
    // ...and the two other re-mount triggers keep their distinction.
    expect(vialCanvasKey(failed, { reduceMotion: true, width: 60 })).not.toBe(first)
    expect(vialCanvasKey(failed, { reduceMotion: false, width: 96 })).not.toBe(first)
    expect(vialCanvasKey(failed, { reduceMotion: false, width: 60 })).toBe(first)
  })
})
