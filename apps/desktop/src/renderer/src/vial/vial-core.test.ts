/**
 * The donor core against a fake `<canvas>`: this is where the canvas2d fallback gets tested
 * without a GPU, and where the host seam (fill / maxTokens / streaming / reduceMotion) is
 * pinned down. Vitest runs in the `node` environment here, so there is no real 2D context —
 * a recording stub stands in for one.
 */
import { describe, expect, it, vi } from 'vitest'
import { WAVE_NODES, mountPhysicalWaterVial } from './vial-core.js'
import type { VialMountOptions } from './vial-core.js'

interface RecordingContext {
  calls: string[]
  texts: string[]
}

function fakeContext(record: RecordingContext): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => {} }
  const methods = [
    'save',
    'restore',
    'beginPath',
    'closePath',
    'moveTo',
    'lineTo',
    'arcTo',
    'ellipse',
    'fill',
    'stroke',
    'fillRect',
    'clearRect',
    'setTransform',
    'translate',
    'rotate',
    'scale',
    'rect',
    'arc',
  ]
  const ctx: Record<string, unknown> = {
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    fillText: (text: string) => {
      record.calls.push('fillText')
      record.texts.push(text)
    },
    measureText: () => ({ width: 8 }),
  }
  for (const name of methods) {
    ctx[name] = () => {
      record.calls.push(name)
    }
  }
  return ctx as unknown as CanvasRenderingContext2D
}

function fakeCanvas(record: RecordingContext): {
  canvas: HTMLCanvasElement
  glRequests: string[]
  ctx: CanvasRenderingContext2D
} {
  const glRequests: string[] = []
  const ctx = fakeContext(record)
  const canvas = {
    width: 0,
    height: 0,
    style: {},
    className: '',
    getContext: (kind: string) => {
      glRequests.push(kind)
      return kind === '2d' ? ctx : null
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 60, height: 137 }),
  }
  return { canvas: canvas as unknown as HTMLCanvasElement, glRequests, ctx }
}

function mounted(options: VialMountOptions = {}) {
  const record: RecordingContext = { calls: [], texts: [] }
  const { canvas, glRequests } = fakeCanvas(record)
  const vial = mountPhysicalWaterVial(canvas, { renderer: '2d', ...options })
  return { vial, record, glRequests }
}

describe('mountPhysicalWaterVial (canvas2d fallback)', () => {
  it('renders without WebGL2 when the host forces the 2d path', () => {
    const { vial, record, glRequests } = mounted()
    expect(vial.getDebugState().rendererMode).toBe('2d')
    expect(glRequests).not.toContain('webgl2')
    expect(record.calls.length).toBeGreaterThan(0)
    vial.dispose()
  })

  it('falls back to 2d on its own when webgl2 is unavailable', () => {
    const record: RecordingContext = { calls: [], texts: [] }
    const { canvas } = fakeCanvas(record)
    const vial = mountPhysicalWaterVial(canvas)
    expect(vial.getDebugState().rendererMode).toBe('2d')
    expect(record.calls.length).toBeGreaterThan(0)
    vial.dispose()
  })

  it('drives the water level from getState().fill', () => {
    let fill = 0
    const { vial } = mounted({ getState: () => ({ fill, isDark: true }) })
    for (let i = 0; i < 120; i += 1) vial.step(1 / 60)
    // The donor floors the level at 0.06 so the tube never looks broken/empty.
    expect(vial.getDebugState().fill).toBeCloseTo(0.06, 3)

    fill = 0.75
    for (let i = 0; i < 120; i += 1) vial.step(1 / 60)
    // The core eases toward the target (dt * 6.0), it does not jump.
    expect(vial.getDebugState().fill).toBeCloseTo(0.75, 2)
    vial.dispose()
  })

  it('scales the etched ruler with the host window, not with the donor 512K constant', () => {
    const withWindow = mounted({ getState: () => ({ fill: 0.5, maxTokens: 400_000, isDark: true }) })
    withWindow.vial.step(1 / 60)
    // Labels are re-etched whenever the scale signature changes, so read the distinct set.
    expect([...new Set(withWindow.record.texts)]).toEqual(['100k', '200k', '300k'])
    withWindow.vial.dispose()

    const withoutLabels = mounted({
      showScaleLabels: false,
      getState: () => ({ fill: 0.5, maxTokens: 400_000, isDark: true }),
    })
    withoutLabels.vial.step(1 / 60)
    expect(withoutLabels.record.texts).toEqual([])
    withoutLabels.vial.dispose()
  })

  it('snaps to a static fill under reduceMotion and never settles into sloshing', () => {
    const { vial } = mounted({ reduceMotion: true, getState: () => ({ fill: 0.42, isDark: true }) })
    vial.step(1 / 60)
    expect(vial.getDebugState().fill).toBeCloseTo(0.42, 5)
    expect(vial.isSettled()).toBe(true)
    vial.dispose()
  })

  it('agitate() does not throw and keeps the surface unsettled while streaming', () => {
    const { vial } = mounted({ getState: () => ({ fill: 0.4, streaming: true, isDark: true }) })
    vial.agitate(2.2)
    vial.step(1 / 60)
    expect(vial.getDebugState().streaming).toBe(true)
    expect(vial.isSettled()).toBe(false)
    vial.dispose()
  })

  it('dispose() is safe twice and leaves step() inert', () => {
    const { vial } = mounted()
    vial.step(1 / 60)
    vial.dispose()
    expect(() => vial.step(1 / 60)).not.toThrow()
    expect(() => vial.dispose()).not.toThrow()
  })

  it('exposes the donor field size so the seam cannot silently change shape', () => {
    expect(WAVE_NODES).toBe(24)
  })
})

describe('createWaterVialPhysics', () => {
  it('keeps a 24-node height field and conserves volume on average', async () => {
    const { createWaterVialPhysics } = await import('./vial-core.js')
    const phys = createWaterVialPhysics({ fill: 0.5, streaming: false })
    expect(phys.waveH).toHaveLength(WAVE_NODES)
    phys.injectSlosh(1.6)
    const before = Array.from(phys.waveH)
    for (let i = 0; i < 60; i += 1) phys.step(1 / 60)
    const moved = Array.from(phys.waveH).some((value, index) => value !== before[index])
    expect(moved).toBe(true)
    // The 0.025 mean-fix pulls the field back to rest, so it does not drift the level.
    const mean = Array.from(phys.waveH).reduce((sum, value) => sum + value, 0) / WAVE_NODES
    expect(Math.abs(mean)).toBeLessThan(0.5)
    expect(phys.getSnapshot().fill).toBeCloseTo(0.5, 2)
  })
})

describe('no browser host refs', () => {
  it('mounts with `document` and `window` absent (the module must stay host-free)', () => {
    vi.stubGlobal('document', undefined)
    vi.stubGlobal('window', undefined)
    try {
      const { vial } = mounted({ getState: () => ({ fill: 0.3, isDark: true }) })
      vial.step(1 / 60)
      expect(vial.getDebugState().rendererMode).toBe('2d')
      vial.dispose()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
