/**
 * The failure state's markup (B1). `renderToStaticMarkup` instead of a DOM harness: the
 * project's vitest environment is `node` with no jsdom, and mounting the live `Vial` would
 * need a canvas the failure state exists to avoid. What matters here is the static contract —
 * an etched frame carrying `data-vial-frame`, never a `<canvas>` for a GPU-less machine.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { VIAL_UNAVAILABLE_CAPTION, VialUnavailable } from './vial-frame'

const render = (props: Parameters<typeof VialUnavailable>[0]): string =>
  renderToStaticMarkup(createElement(VialUnavailable, props))

describe('VialUnavailable', () => {
  it('renders the etched frame and no canvas at all', () => {
    const html = render({ width: 60, height: 137 })
    expect(html).toContain('data-vial-frame="unavailable"')
    expect(html).toContain('bv-glass')
    expect(html).toContain('bv-etched')
    expect(html).not.toContain('<canvas')
  })

  it('keeps the canvas box so the composer does not shift when a machine falls back', () => {
    expect(render({ width: 60, height: 137 })).toContain('width:60px;height:137px')
    expect(render({ width: 96, height: 220 })).toContain('width:96px;height:220px')
  })

  it('says why there is no surface, for e2e and for assistive tech', () => {
    expect(render({ width: 60, height: 137 })).toContain('data-vial-failure="no-context"')
    expect(render({ width: 60, height: 137, reason: 'mount-failed' })).toContain(
      'data-vial-failure="mount-failed"',
    )
    const html = render({ width: 60, height: 137 })
    expect(html).toContain('role="img"')
    expect(html).toContain('aria-label="Context vial unavailable')
    expect(html).toContain('title="The vial could not get a drawing surface')
  })

  it('names its caption for the label row', () => {
    expect(VIAL_UNAVAILABLE_CAPTION).toBe('vial unavailable')
  })
})
