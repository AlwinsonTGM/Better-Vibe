import type { ModelCatalogEntry, ThreadModels } from '../../../shared/ipc'

/**
 * Join the two model sources (T3/V2), keeping each one's job straight:
 *
 * - The SESSION (`configOptions[id="model"]`) decides which models exist and what
 *   they are called — it is the only list `session/set_config_option` will accept.
 * - The on-disk CATALOGUE (`$VIBE_HOME`, via `modelCatalog:list`) only enriches:
 *   context window for the row caption and publisher for the provider family,
 *   matched by id or by one of its aliases (a session's option `value` is the
 *   `config.toml` ALIAS, not always the catalogue id — `deepseek-flash` vs
 *   `deepseek-v4-1-flash-1017`).
 *
 * A session model with no catalogue match still becomes a row: it simply has no
 * context caption. Nothing here throws on a stale or partial catalogue.
 *
 * ## Which window every surface shows (the #8 label ruling, P1/#21)
 *
 * Two numbers describe a model's context and they disagree: the provider's
 * `max_context_length` (1,048,576 for `zai-glm-5-3`) and the window the SESSION is
 * actually counting against (`usage_update.size`, 400,000 for the same model — Vibe's
 * auto-compact threshold). The app tells one story, and `resolveContextWindow` below is
 * the only place that decides it:
 *
 * - Once the session reports a window, that number is what every surface shows. A model
 *   whose own maximum is SMALLER keeps its own maximum (a 262K model cannot hold 400K),
 *   and says so (`windowSource: 'model-max'`).
 * - With no session report yet (a draft, or before the first `usage_update`), the
 *   denominator is the model's configured maximum — `config.toml`'s
 *   `max_context_length` where it states one, else the cached catalogue's.
 *
 * The dropdown rows and the context vial both call that resolver, so the same
 * `{model, sessionWindow}` pair prints the same denominator in both places. Neither
 * surface has a private window vocabulary to drift back into (the vial used to print
 * `usage_update.size` past a smaller model maximum).
 *
 * Duplicates: the session can advertise the same model twice (catalogue id
 * `deepseek-v4-1-flash-1017` and `config.toml` alias `deepseek-flash` are both
 * selectable values). Both stay pickable — they are separate wire values — but the
 * alias row is annotated (`aliasOf`) so the list never looks like it lost or doubled a
 * model by accident.
 */

/**
 * Where a denominator came from, in the app's ONE vocabulary: the session's own report,
 * or the model's configured maximum. The dropdown's caption and the vial's label both
 * print this, so a number always travels with the same provenance on either surface.
 */
export type ContextWindowSource = 'session' | 'model-max'

/** The ruling's answer for one model: the denominator, and which maximum it is. */
export interface ContextWindowRuling {
  /** Tokens to gauge/caption against, or null when nothing is known. */
  window: number | null
  /** Provenance of `window`; null exactly when `window` is null. */
  source: ContextWindowSource | null
}

/** A positive, finite token count; anything else (0, -1, NaN, Infinity) is "not reported". */
function usableWindow(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null
  return value
}

/**
 * THE context-window ruling (P1/#21), and the only place it is decided.
 *
 * - The session's reported window wins — it is the wall the session actually hits and
 *   the number Vibe's own compaction reacts to.
 * - UNLESS the model's configured maximum is smaller: a 262K model cannot hold a 400K
 *   window, so it keeps its own maximum and says so (`source: 'model-max'`).
 * - With no session report, the model's configured maximum is the denominator.
 *
 * Both the dropdown rows (`buildPickerModels`) and the vial's gauge (`vial-state.ts`)
 * call this, so the same `{model, sessionWindow}` pair cannot print two numbers.
 */
export function resolveContextWindow(
  sessionWindow: number | null,
  modelMaxWindow: number | null,
): ContextWindowRuling {
  const reported = usableWindow(sessionWindow)
  const modelMax = usableWindow(modelMaxWindow)
  if (reported === null) {
    return { window: modelMax, source: modelMax === null ? null : 'model-max' }
  }
  if (modelMax !== null && modelMax < reported) return { window: modelMax, source: 'model-max' }
  return { window: reported, source: 'session' }
}

/** A model as the dropdown sees it: the wire id plus what a row can caption it with. */
export interface PickerModel {
  /** What `session/set_config_option {configId:'model'}` carries — the option `value`. */
  id: string
  name: string
  /** The catalogue's own `max_context_length`, before the session window caps it. */
  modelMaxWindow: number | null
  /**
   * The window a row captions: the session's effective window when it has reported
   * one, else the model's configured maximum. See the header for the ruling.
   */
  contextWindow: number | null
  /** Where `contextWindow` came from, so the caption can say "max". */
  windowSource: ContextWindowSource | null
  /** Provider family caption (`Mistral`, `Z.ai`, …); null when nothing says. */
  provider: string | null
  /**
   * The catalogue id, when this option is a secondary name for a model the session also
   * advertises under its canonical id (the `deepseek-flash` / `deepseek-v4-1-flash-1017` pair).
   */
  aliasOf: string | null
  /** Whether this is the session's current model. */
  current: boolean
}

export function buildPickerModels(
  models: ThreadModels,
  catalog: ModelCatalogEntry[],
  sessionWindow: number | null = null,
): PickerModel[] {
  return models.availableModels.map((model) => {
    const entry = findEntry(catalog, model.modelId)
    const modelMaxWindow = entry?.contextWindow ?? null
    const ruling = resolveContextWindow(sessionWindow, modelMaxWindow)
    const canonical = entry?.modelId ?? null
    return {
      id: model.modelId,
      name: model.name,
      modelMaxWindow,
      contextWindow: ruling.window,
      windowSource: ruling.source,
      provider: providerLabel(entry?.publisher ?? null, model.modelId),
      // The session advertised this model under a secondary name: same model, other
      // wire value. Null when the option value IS the catalogue id.
      aliasOf: canonical !== null && canonical !== model.modelId ? canonical : null,
      current: model.modelId === models.currentModelId,
    }
  })
}

/**
 * Display order for the dropdown: peers of one provider stack together, providers
 * alphabetically, and models nothing can place last (they are still pickable). The
 * session's own order is the tiebreaker inside a pair, which keeps it stable.
 */
export function orderModels(models: PickerModel[]): PickerModel[] {
  return models
    .map((model, index) => ({ model, index }))
    .sort((a, b) => {
      if (a.model.provider !== b.model.provider) {
        if (a.model.provider === null) return 1
        if (b.model.provider === null) return -1
        return a.model.provider.localeCompare(b.model.provider, 'en')
      }
      const byName = a.model.name.localeCompare(b.model.name, 'en')
      return byName !== 0 ? byName : a.index - b.index
    })
    .map(({ model }) => model)
}

/** The catalogue entry answering to `id`, by id or alias. */
export function findEntry(
  catalog: ModelCatalogEntry[],
  id: string,
): ModelCatalogEntry | null {
  return (
    catalog.find((entry) => entry.modelId === id) ??
    catalog.find((entry) => entry.aliases.includes(id)) ??
    null
  )
}

/** The catalogue entry for a session model id — the vial's fallback window source. */
export function contextWindowFor(
  catalog: ModelCatalogEntry[],
  modelId: string | null,
): number | null {
  if (!modelId) return null
  return findEntry(catalog, modelId)?.contextWindow ?? null
}

/** Publisher keys the catalogue uses → the caption a row shows. */
const PUBLISHER_LABELS: Record<string, string> = {
  mistral: 'Mistral',
  zai: 'Z.ai',
  deepseek: 'DeepSeek',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  alibaba: 'Alibaba',
  qwen: 'Alibaba',
  meta: 'Meta',
  google: 'Google',
}

/**
 * Id prefixes → provider family, for the models the catalogue does not know (a
 * `config.toml`-only or local entry, whose `[[models]]` block the catalogue merge
 * cannot enrich with a publisher). Ordered: the first match wins.
 */
const ID_PROVIDERS: [RegExp, string][] = [
  [/^(zai|glm)/, 'Z.ai'],
  [/^(deepseek|deepseek-ai)/, 'DeepSeek'],
  [/^(mistral|devstral|pixtral|codestral|magistral)/, 'Mistral'],
  [/^(gpt|chatgpt|openai|o[1-9])/, 'OpenAI'],
  [/^claude/, 'Anthropic'],
  [/^qwen/, 'Alibaba'],
  [/^llama/, 'Meta'],
  [/^gemini/, 'Google'],
]

/**
 * The provider family caption: the catalogue's `publisher`, prettified; failing that
 * (the catalogue is missing, or the model is one only `config.toml` knows) the family
 * the model id names. Null when neither says anything — a row without a caption still
 * picks, and inventing a provider would be worse than showing none.
 */
export function providerLabel(publisher: string | null, modelId: string): string | null {
  const key = publisher?.trim().toLowerCase()
  if (key) return PUBLISHER_LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1)
  const id = modelId.toLowerCase()
  return ID_PROVIDERS.find(([pattern]) => pattern.test(id))?.[1] ?? null
}

/**
 * A context window as a row caption: `1M`, `400K`, `262K`. Decimal (10^6 / 10^3), not
 * binary: token budgets are decimal numbers in both sources — `auto_compact_threshold`
 * 400_000 and `max_context_length` 1_000_000 — so a binary division would render the
 * same nominal "1M" as 977K next to 1M and invent a difference that is not there.
 * Null when nothing is known: a row with no caption still picks.
 */
export function formatContextWindow(tokens: number | null): string | null {
  if (tokens === null || !Number.isFinite(tokens) || tokens <= 0) return null
  if (tokens >= 1_000_000) {
    // One decimal is enough to distinguish 1.5M from 1M, and rounding first means
    // 1,048,576 — the catalogue's "1M" — does not render as "1.0M".
    const millions = Math.round((tokens / 1_000_000) * 10) / 10
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`
  }
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K`
  return String(tokens)
}

/**
 * The caption plus its provenance, for a row's second line and its tooltip:
 * `400K · session window` vs `1M max`.
 */
export function describeContextWindow(
  tokens: number | null,
  source: ContextWindowSource | null,
): string | null {
  const caption = formatContextWindow(tokens)
  if (caption === null) return null
  return source === 'model-max' ? `${caption} max` : caption
}
