/**
 * The seam between ACP telemetry and the shallow-water vial (T2).
 *
 * The donor's `vial-core.js` renders a tube whose water level means "how much of the context
 * window is consumed". It knows nothing about sessions; this module turns what the app
 * already knows into the three numbers the core wants — `fill`, `maxTokens`, `streaming` —
 * and decides when the surface should be disturbed.
 *
 * ## Which context window is THE window
 *
 * Two numbers exist and they disagree. ACP `usage_update.size` is what the agent itself is
 * counting against (observed 400,000 for `zai-glm-5-3`); `max_context_length` in
 * `~/.vibe/config.toml` is the provider's raw ceiling (1,000,000 for the same model). The
 * vial gauges the EFFECTIVE window — `usage_update.size` — because that is the wall the
 * session actually hits, and it is what Vibe's own compaction reacts to. The raw ceiling is
 * only a FALLBACK for a session that has not reported a size yet.
 *
 * P1 (#21): that ruling is NOT decided here any more. `resolveContextWindow` in
 * `../model-picker/catalog-merge` owns it (session window, capped by a SMALLER model
 * maximum, else the model's configured maximum) and the dropdown rows read the same
 * function. The vial was the surface printing a denominator no row printed — `usage.size`
 * past a smaller model maximum — so it now just relays what the ruling says, source and
 * all, instead of keeping a vocabulary of its own (`'configured-limit'` → the rows' and
 * the vial's shared `'session' | 'model-max'`).
 *
 * Nothing here hardcodes 512,000 (the donor's own budget): an unknown window stays `null`
 * and the vial renders an honest empty tube rather than a made-up denominator.
 *
 * ## What the label may claim (B1)
 *
 * The first version of this label rendered every number it had: `CONTEXT — / 1,048,576 0%
 * model limit`. Both extras were noise. A `0%` before the agent has reported a single token
 * is not a reading, it is an absence dressed as one; and the italic "model limit" asserted a
 * provenance the number does not always have (the app's configured window wins over the
 * catalogue's raw ceiling whenever `config.toml` states one, so the denominator is the
 * CONFIGURED limit, not the provider's). See `vialLabel`: no percentage until BOTH numbers
 * exist, and the provenance travels as data (`windowSource`) plus a tooltip instead of as
 * italic text.
 */

import type { ContextUsage } from '../conversation/reducer'
import { resolveContextWindow, type ContextWindowSource } from '../model-picker/catalog-merge'
import type { VialAccentTone } from './vial-core.js'

/** What the vial renders: the gauge inputs plus the two flags the label needs. */
export interface VialReading {
  /** Tokens attributed to the session's context, or null before any `usage_update`. */
  tokens: number | null
  /** Denominator in tokens: the effective window, or null when nothing is known. */
  contextWindow: number | null
  /** Consumed fraction, clamped to 0..1. 0 when no trustworthy reading exists. */
  fill: number
  /** A turn is in flight. */
  streaming: boolean
  /**
   * Where the denominator came from, straight from the ruling — the dropdown's own
   * vocabulary, so a row and the vial can never describe the same number differently.
   * `'model-max'` when the model's own maximum is the denominator (no session report yet,
   * or a maximum smaller than the session's window).
   */
  windowSource: ContextWindowSource | null
}

export interface VialReadingInput {
  usage: ContextUsage | null
  streaming: boolean
  /** Raw `max_context_length` for the active model, when the app has it. Fallback only. */
  fallbackContextWindow?: number | null
}

/** Consumed fraction, clamped to 0..1 (a ratio past 1 is real: the tube fills up). */
export function vialFill(tokens: number | null, contextWindow: number | null): number {
  if (tokens === null || contextWindow === null) return 0
  if (!Number.isFinite(tokens) || tokens <= 0 || contextWindow <= 0) return 0
  return Math.min(1, tokens / contextWindow)
}

export function deriveVialReading({
  usage,
  streaming,
  fallbackContextWindow = null,
}: VialReadingInput): VialReading {
  const { window: contextWindow, source: windowSource } = resolveContextWindow(
    usage?.size ?? null,
    fallbackContextWindow,
  )
  const tokens = usage && Number.isFinite(usage.used) && usage.used >= 0 ? usage.used : null
  return {
    tokens,
    contextWindow,
    fill: vialFill(tokens, contextWindow),
    streaming,
    windowSource,
  }
}

/** Minimum gap between token-driven splashes, so a fast turn does not pump the water. */
export const VIAL_AGITATE_MIN_INTERVAL_MS = 220
/** Prompt sent / streaming start: a visible splash. */
export const VIAL_STREAM_START_IMPULSE = 2.2
/** Turn settled: a smaller settling wave. */
export const VIAL_STREAM_END_IMPULSE = 0.9
/** Cap for token-driven splashes (the core clamps to ±3.8 itself). */
export const VIAL_MAX_TOKEN_IMPULSE = 1.8

export interface VialActivity {
  tokens: number | null
  streaming: boolean
}

/**
 * How hard to disturb the water for one observed change, in the core's impulse units.
 * Zero means "leave it alone".
 *
 * Order matters: a turn boundary always splashes (that is the cue the user reads), while a
 * token delta is throttled and scaled by how much was consumed — a `/compact` or a big paste
 * throws more water than a one-line reply.
 */
export function vialAgitation(
  previous: VialActivity,
  next: VialActivity,
  { sinceLastMs, reduceMotion }: { sinceLastMs: number; reduceMotion: boolean },
): number {
  // Reduced motion means a static fill: the core would not integrate the wave field anyway,
  // so do not spend the energy or fire the splash.
  if (reduceMotion) return 0
  if (previous.streaming !== next.streaming) {
    return next.streaming ? VIAL_STREAM_START_IMPULSE : VIAL_STREAM_END_IMPULSE
  }
  if (previous.tokens === null || next.tokens === null) return 0
  const delta = next.tokens - previous.tokens
  if (delta <= 0 || sinceLastMs < VIAL_AGITATE_MIN_INTERVAL_MS) return 0
  return Math.min(VIAL_MAX_TOKEN_IMPULSE, 0.4 + delta / 6000)
}

/** `14634` -> `14,634`. Deterministic (no locale), so the label is stable across platforms. */
export function formatVialTokens(tokens: number): string {
  const rounded = Math.round(tokens)
  const sign = rounded < 0 ? '-' : ''
  const digits = String(Math.abs(rounded))
  let grouped = ''
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) grouped += ','
    grouped += digits[i]
  }
  return sign + grouped
}

/**
 * `0.0367` -> `3.7%`. One decimal below 10% (a fresh session should not read as `0%` when it
 * is not), whole percents above it.
 */
export function formatVialPercent(fill: number): string {
  if (!Number.isFinite(fill) || fill <= 0) return '0%'
  const percent = Math.min(1, fill) * 100
  if (percent < 10) return `${(Math.round(percent * 10) / 10).toFixed(1)}%`
  return `${Math.round(percent)}%`
}

/** The placeholder the label shows for a number the session has not reported yet. */
export const VIAL_EMPTY = '—'

/**
 * Where the denominator came from — the ruling's own vocabulary (`ContextWindowSource`)
 * plus `'none'` for "no denominator at all". Deliberately not a third word for the same
 * thing: the dropdown's caption and this label must agree, so `'configured-limit'` (the
 * vial's old private name for the model maximum) is gone.
 */
export type VialWindowSource = ContextWindowSource | 'none'

/** The label's parts, formatted once so the view stays a dumb renderer. */
export interface VialLabel {
  /** Consumed tokens, or `—` before the session's first `usage_update`. */
  tokens: string
  /** The denominator, or `—` when nothing trustworthy is known. */
  window: string
  /** One-decimal percentage — only once BOTH numbers exist, never a fabricated `0%`. */
  percent: string | null
  /** A turn is in flight. */
  streaming: boolean
  /** `session`: the agent's own window. `model-max`: the model's own maximum. */
  windowSource: VialWindowSource
}

/**
 * The context label. Three states, not one:
 *
 * - nothing known: `CONTEXT — / —`
 * - the model's maximum, before the session reports its own window (or because that
 *   maximum is smaller than the reported one): `CONTEXT — / 1,000,000` (no percentage —
 *   there is no consumed count to take one from)
 * - a live reading: `CONTEXT 14,634 / 400,000 3.7%`
 *
 * `windowSource: 'model-max'` is what the view turns into a tooltip; it is never rendered
 * as an italic trailing "model limit", because that badge claimed the number was the
 * provider's raw ceiling even when `config.toml` had set it.
 */
export function vialLabel(reading: VialReading): VialLabel {
  const hasWindow = reading.contextWindow !== null
  return {
    tokens: reading.tokens === null ? VIAL_EMPTY : formatVialTokens(reading.tokens),
    window: hasWindow ? formatVialTokens(reading.contextWindow as number) : VIAL_EMPTY,
    percent: reading.tokens !== null && hasWindow ? formatVialPercent(reading.fill) : null,
    streaming: reading.streaming,
    windowSource: !hasWindow ? 'none' : (reading.windowSource ?? 'none'),
  }
}

/**
 * The model-maximum denominator explained, for the label's `title` and its aria summary.
 * Worded for BOTH ways the ruling lands on the model's maximum: the session has not
 * reported a window yet, or the model's own maximum is smaller than the reported one.
 */
export const VIAL_MODEL_MAX_HINT =
  "This is the model's own maximum context window — shown because the session has not reported its own window yet, or because the model's maximum is smaller than the one it reported."

/** The aria-label/figure summary, in words, including why a denominator is missing. */
export function vialSummary(reading: VialReading): string {
  if (reading.contextWindow === null) return 'Context vial: no context-window reading yet'
  const window = formatVialTokens(reading.contextWindow)
  const source =
    reading.windowSource === 'model-max' ? ' (the model’s own maximum window)' : ''
  const streaming = reading.streaming ? ', turn in flight' : ''
  if (reading.tokens === null) {
    return `Context vial: usage not reported yet, window ${window} tokens${source}${streaming}`
  }
  const used = formatVialTokens(reading.tokens)
  return `Context vial: ${used} of ${window} tokens used, ${formatVialPercent(reading.fill)}${source}${streaming}`
}

/**
 * The liquid's accent, per palette family (#16 item 4).
 *
 * The host hardcoded `'cobalt'` for every quadrant, so the titanium tube read as a saturated
 * cobalt slug inside a family whose own accent is a desaturated steel indigo — the liquid
 * popped out of the palette it was sitting in. The core only knows four tones
 * (`VialAccentTone`), so each family resolves to the nearest one:
 *
 * - `obsidian` — zero-cast black glass carrying slate-cobalt light. `cobalt`, the flagship.
 * - `titanium` — indigo-black METAL. `mono`, the steel end, which is where the family's own
 *   desaturated accent lives; the saturated tint is exactly what read as wrong.
 * - `warm` — clay and alabaster. `amber`, the donor's warm liquid.
 *
 * Anything unrecognised (a hand-edited localStorage value, a family added later and not yet
 * mapped here) falls back to the default family's tone rather than leaving the tube untinted.
 */
export function vialAccentTone(palette: string): VialAccentTone {
  if (palette === 'titanium') return 'mono'
  if (palette === 'warm') return 'amber'
  return 'cobalt'
}
