import { describe, expect, it } from 'vitest'
import {
  VIAL_AGITATE_MIN_INTERVAL_MS,
  VIAL_EMPTY,
  VIAL_MAX_TOKEN_IMPULSE,
  VIAL_MODEL_MAX_HINT,
  VIAL_STREAM_END_IMPULSE,
  VIAL_STREAM_START_IMPULSE,
  deriveVialReading,
  formatVialPercent,
  formatVialTokens,
  vialAccentTone,
  vialAgitation,
  vialFill,
  vialLabel,
  vialSummary,
} from './vial-state'

/**
 * P1/#21: the denominator is the RULING's (`../model-picker/catalog-merge`
 * `resolveContextWindow`), which the dropdown rows read too. What is pinned here is that
 * the vial relays it — including the cap that used to be the vial's own private idea of
 * the window.
 */

describe('deriveVialReading — the window the vial gauges', () => {
  it('prefers the live usage_update size over the model raw limit (T0 watch-item)', () => {
    // Observed on zai-glm-5-3: ACP says 400,000, config.toml says 1,000,000. The session
    // will compact at the former, so that is the window the vial gauges.
    const reading = deriveVialReading({
      usage: { used: 14_634, size: 400_000 },
      streaming: false,
      fallbackContextWindow: 1_000_000,
    })
    expect(reading.contextWindow).toBe(400_000)
    expect(reading.windowSource).toBe('session')
  })

  it('falls back to the model limit only when the session reported no usable size', () => {
    expect(deriveVialReading({ usage: null, streaming: false, fallbackContextWindow: 1_000_000 }).contextWindow).toBe(1_000_000)
    expect(
      deriveVialReading({ usage: { used: 10, size: 0 }, streaming: false, fallbackContextWindow: 512_000 })
        .contextWindow,
    ).toBe(512_000)
    expect(
      deriveVialReading({
        usage: { used: 10, size: Number.NaN },
        streaming: false,
        fallbackContextWindow: 512_000,
      }).contextWindow,
    ).toBe(512_000)
  })

  it('is null when nothing trustworthy is known — never a hardcoded 512000', () => {
    expect(deriveVialReading({ usage: null, streaming: false }).contextWindow).toBeNull()
    expect(
      deriveVialReading({ usage: { used: 10, size: -1 }, streaming: false, fallbackContextWindow: 0 })
        .contextWindow,
    ).toBeNull()
    expect(deriveVialReading({ usage: { used: 10, size: 400_000 }, streaming: false }).contextWindow).toBe(
      400_000,
    )
  })

  it('never gauges a report past a SMALLER model maximum — the ruling, not a private window', () => {
    // P1/#21: the vial used to print 400,000 here while the dropdown row for the same
    // model printed "262K max". The model cannot hold the session's window, so both
    // surfaces now say its own maximum, and the vial's fill is measured against it.
    const reading = deriveVialReading({
      usage: { used: 131_072, size: 400_000 },
      streaming: false,
      fallbackContextWindow: 262_144,
    })
    expect(reading.contextWindow).toBe(262_144)
    expect(reading.windowSource).toBe('model-max')
    expect(reading.fill).toBeCloseTo(0.5, 6)
  })
})

describe('vialFill', () => {
  it('is consumed fraction of the window', () => {
    expect(vialFill(14_634, 400_000)).toBeCloseTo(0.036585, 6)
  })

  it('clamps to 0..1 (a session past its own threshold stays full)', () => {
    expect(vialFill(0, 400_000)).toBe(0)
    expect(vialFill(600_000, 400_000)).toBe(1)
  })

  it('is 0 rather than NaN or Infinity when a number is missing or bogus', () => {
    expect(vialFill(null, 400_000)).toBe(0)
    expect(vialFill(10, null)).toBe(0)
    expect(vialFill(Number.NaN, 400_000)).toBe(0)
    expect(vialFill(10, 0)).toBe(0)
  })
})

describe('deriveVialReading', () => {
  it('carries tokens, window, fill and streaming from a live reading', () => {
    const reading = deriveVialReading({ usage: { used: 100_000, size: 400_000 }, streaming: true })
    expect(reading).toEqual({
      tokens: 100_000,
      contextWindow: 400_000,
      fill: 0.25,
      streaming: true,
      windowSource: 'session',
    })
  })

  it('marks a model-maximum window so the label can say so', () => {
    const reading = deriveVialReading({
      usage: null,
      streaming: false,
      fallbackContextWindow: 1_000_000,
    })
    expect(reading.contextWindow).toBe(1_000_000)
    expect(reading.windowSource).toBe('model-max')
    expect(reading.fill).toBe(0)
    expect(reading.tokens).toBeNull()
  })

  it('renders an honest empty gauge before any usage_update arrives', () => {
    const reading = deriveVialReading({ usage: null, streaming: false })
    expect(reading.contextWindow).toBeNull()
    expect(reading.windowSource).toBeNull()
    expect(reading.fill).toBe(0)
    expect(vialSummary(reading)).toBe('Context vial: no context-window reading yet')
  })
})

describe('vialAgitation', () => {
  const still = { tokens: 100_000, streaming: true }

  it('splashes when a turn opens and again when it settles', () => {
    expect(
      vialAgitation(
        { tokens: 90_000, streaming: false },
        { tokens: 100_000, streaming: true },
        { sinceLastMs: 0, reduceMotion: false },
      ),
    ).toBe(VIAL_STREAM_START_IMPULSE)
    expect(
      vialAgitation(still, { tokens: 100_000, streaming: false }, { sinceLastMs: 0, reduceMotion: false }),
    ).toBe(VIAL_STREAM_END_IMPULSE)
  })

  it('scales a token-driven splash by how much was consumed, and caps it', () => {
    const small = vialAgitation(
      { tokens: 100_000, streaming: true },
      { tokens: 101_000, streaming: true },
      { sinceLastMs: 1_000, reduceMotion: false },
    )
    const huge = vialAgitation(
      { tokens: 100_000, streaming: true },
      { tokens: 300_000, streaming: true },
      { sinceLastMs: 1_000, reduceMotion: false },
    )
    expect(small).toBeGreaterThan(0.4)
    expect(huge).toBe(VIAL_MAX_TOKEN_IMPULSE)
  })

  it('throttles: no impulse inside the minimum interval, or for an unchanged reading', () => {
    const args = [still, { tokens: 150_000, streaming: true }] as const
    expect(vialAgitation(args[0], args[1], { sinceLastMs: VIAL_AGITATE_MIN_INTERVAL_MS - 1, reduceMotion: false })).toBe(0)
    expect(vialAgitation(still, still, { sinceLastMs: 5_000, reduceMotion: false })).toBe(0)
  })

  it('never splashes under reduced motion — the fill is static by design', () => {
    expect(
      vialAgitation(
        { tokens: 0, streaming: false },
        { tokens: 200_000, streaming: true },
        { sinceLastMs: 10_000, reduceMotion: true },
      ),
    ).toBe(0)
  })
})

describe('labels', () => {
  it('groups tokens deterministically', () => {
    expect(formatVialTokens(0)).toBe('0')
    expect(formatVialTokens(999)).toBe('999')
    expect(formatVialTokens(14_634)).toBe('14,634')
    expect(formatVialTokens(1_000_000)).toBe('1,000,000')
    expect(formatVialTokens(-1234)).toBe('-1,234')
  })

  it('keeps one decimal under 10% so a fresh session does not read as 0%', () => {
    expect(formatVialPercent(0)).toBe('0%')
    expect(formatVialPercent(0.036585)).toBe('3.7%')
    expect(formatVialPercent(0.25)).toBe('25%')
    expect(formatVialPercent(1.4)).toBe('100%')
  })

  it('summarises the reading for assistive tech', () => {
    expect(
      vialSummary(deriveVialReading({ usage: { used: 14_634, size: 400_000 }, streaming: true })),
    ).toBe('Context vial: 14,634 of 400,000 tokens used, 3.7%, turn in flight')
    expect(
      vialSummary(deriveVialReading({ usage: null, streaming: false, fallbackContextWindow: 512_000 })),
    ).toBe(
      'Context vial: usage not reported yet, window 512,000 tokens (the model’s own maximum window)',
    )
  })
})

describe('vialLabel (B1 label redesign)', () => {
  it('a fresh session shows the model maximum and NO fabricated percentage', () => {
    // v2 shipped `CONTEXT — / 1,048,576 0% model limit`: a 0% for a count nobody reported.
    const label = vialLabel(deriveVialReading({ usage: null, streaming: false, fallbackContextWindow: 1_000_000 }))
    expect(label).toEqual({
      tokens: VIAL_EMPTY,
      window: '1,000,000',
      percent: null,
      streaming: false,
      windowSource: 'model-max',
    })
    // Which reads exactly `CONTEXT — / 1,000,000`.
    expect(`${label.tokens} / ${label.window}`).toBe('— / 1,000,000')
  })

  it('switches to the effective window once usage_update.size arrives, and keeps a percentage', () => {
    const label = vialLabel(deriveVialReading({ usage: { used: 14_634, size: 400_000 }, streaming: true }))
    expect(label).toEqual({
      tokens: '14,634',
      window: '400,000',
      percent: '3.7%',
      streaming: true,
      windowSource: 'session',
    })
  })

  it('reports zero used tokens as a real reading — 0 / 400,000 still gets a percentage', () => {
    const label = vialLabel(deriveVialReading({ usage: { used: 0, size: 400_000 }, streaming: false }))
    expect(label.tokens).toBe('0')
    expect(label.percent).toBe('0%')
    expect(label.windowSource).toBe('session')
  })

  it('claims no provenance at all when there is no window', () => {
    const label = vialLabel(deriveVialReading({ usage: null, streaming: false }))
    expect(label).toEqual({
      tokens: VIAL_EMPTY,
      window: VIAL_EMPTY,
      percent: null,
      streaming: false,
      windowSource: 'none',
    })
  })

  it('sources the pre-usage denominator as the model maximum, in the rows’ own words', () => {
    // config.toml sets max_context_length = 1000000 for a model the catalogue lists at
    // 1048576. The number stays this model's configured maximum — but the SOURCE WORD is
    // the dropdown's (`model-max`), not a third one the vial invented, so one caption
    // vocabulary is all the app has.
    const label = vialLabel(deriveVialReading({ usage: null, streaming: false, fallbackContextWindow: 1_000_000 }))
    expect(label.windowSource).toBe('model-max')
    expect(VIAL_MODEL_MAX_HINT).toContain('maximum context window')
  })

  it('says the same thing when a reported window is capped by a smaller maximum', () => {
    const label = vialLabel(
      deriveVialReading({ usage: { used: 1_000, size: 400_000 }, streaming: false, fallbackContextWindow: 262_144 }),
    )
    expect(label.windowSource).toBe('model-max')
    expect(label.window).toBe('262,144')
    expect(label.percent).toBe('0.4%')
  })
})

/**
 * The liquid's accent per palette family (#16 item 4). The bug this pins: a hardcoded
 * `'cobalt'` put a saturated blue slug in the titanium quadrants, whose own accent is a
 * desaturated steel indigo.
 */
describe('vialAccentTone', () => {
  it('resolves each family onto the donor tone closest to its accent', () => {
    expect(vialAccentTone('obsidian')).toBe('cobalt')
    expect(vialAccentTone('titanium')).toBe('mono')
    expect(vialAccentTone('warm')).toBe('amber')
  })

  it('falls back to the default family for an unknown id rather than leaving the tube untinted', () => {
    expect(vialAccentTone('')).toBe('cobalt')
    expect(vialAccentTone('nonsense')).toBe('cobalt')
  })
})
