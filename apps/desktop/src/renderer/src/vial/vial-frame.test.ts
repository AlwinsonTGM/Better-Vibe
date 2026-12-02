/**
 * The failure state's markup (B1). `renderToStaticMarkup` instead of a DOM harness: the
 * project's vitest environment is `node` with no jsdom, and mounting the live `Vial` would
 * need a canvas the failure state exists to avoid. What matters here is the static contract —
 * an etched frame carrying `data-vial-frame`, never a `<canvas>` for a GPU-less machine.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { VIAL_RETRY_LABEL, VIAL_UNAVAILABLE_CAPTION, VialUnavailable } from './vial-frame'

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

  it('carries no retry control when there is nothing to retry', () => {
    expect(render({ width: 60, height: 137 })).not.toContain('data-vial-retry')
  })
})

/**
 * P2 (#22): the one-shot failure state's way back. What is pinned here is the static
 * contract — a real, named, keyboard-reachable button INSIDE the etched frame, a sibling of
 * the `role="img"` drawing (interactive content inside `role="img"` is hidden from assistive
 * tech), and an arrival that is token-driven so both motion vetoes collapse it upstream.
 */
describe('VialUnavailable retry (P2)', () => {
  const renderRetry = (over: Partial<Parameters<typeof VialUnavailable>[0]> = {}): string =>
    render({ width: 60, height: 137, onRetry: () => {}, ...over })

  it('renders a real button with an accessible name and a tooltip', () => {
    const html = renderRetry()
    expect(html).toContain('data-vial-retry')
    expect(html).toMatch(/<button[^>]*type="button"/)
    expect(html).toContain(`aria-label="${VIAL_RETRY_LABEL}"`)
    // Keyboard reachable: no tabindex fence, and the button is not disabled after a failure
    // (a retry that fails again must stay pressable — that is the honesty the ticket asks).
    expect(html).not.toContain('tabindex="-1"')
    expect(html).not.toMatch(/ disabled[\s>=]/)
  })

  it('puts the button beside the drawing, never inside the role="img" figure', () => {
    const html = renderRetry()
    const beforeButton = html.slice(0, html.indexOf('<button'))
    // Exactly one div is still open where the button starts — the frame itself. The
    // `role="img"` figure has already closed, so the button is a SIBLING of it, not a
    // descendant (interactive content inside `role="img"` is hidden from assistive tech).
    expect(beforeButton.split('<div').length - beforeButton.split('</div>').length).toBe(1)
    expect(beforeButton).toContain('role="img"')
    expect(html).toContain('data-vial-retry')
  })

  it('keeps the failure state honest: same reason, same caption, same box', () => {
    const html = renderRetry({ reason: 'mount-failed' })
    expect(html).toContain('data-vial-failure="mount-failed"')
    expect(html).toContain('data-vial-frame="unavailable"')
    expect(html).toContain('width:60px;height:137px')
    // The retry does not restyle the state into a "fixed" one: the tube stays dry.
    expect(html).toContain('bv-etched')
  })

  it('arrives on the motion tokens, so tier off and reduced motion collapse it upstream', () => {
    const html = renderRetry()
    // No hand-rolled duration: the `micro` spring (the donor's glyph preset) supplies it, and
    // `motion-tokens.css` collapses every duration at `data-motion='off'` / reduced motion.
    expect(html).toContain('var(--bv-spring-micro-duration)')
    expect(html).toContain('var(--bv-spring-micro-ease)')
    expect(html).not.toMatch(/animation:[^"]*\d+ms/)
  })
})
