import type { ModelCatalogEntry, ThreadModels } from '../../../shared/ipc'
import { familyOf } from './families'
import type { PickerModel } from './placement'

/**
 * Join the two model sources (T3), keeping each one's job straight:
 *
 * - The SESSION (`configOptions[id="model"]`) decides which models exist and what
 *   they are called — it is the only list `session/set_config_option` will accept.
 * - The on-disk CATALOGUE (`$VIBE_HOME`, via `modelCatalog:list`) only enriches:
 *   context window for the tile caption, matched by id or by one of its aliases
 *   (a session's option `value` is the `config.toml` ALIAS, not always the catalogue
 *   id — `deepseek-flash` vs `deepseek-v4-1-flash-1017`).
 *
 * A session model with no catalogue match still becomes a tile: it simply has no
 * context caption. Nothing here throws on a stale or partial catalogue.
 *
 * ## Which window a caption shows (the #6 ruling)
 *
 * Two numbers describe a model's context and they disagree: the provider's
 * `max_context_length` (1,048,576 for `zai-glm-5-3`) and the window the SESSION is
 * actually counting against (`usage_update.size`, 400,000 for the same model — Vibe's
 * auto-compact threshold). The app tells one story by preferring the session's number:
 *
 * - `usage_update.size` is one number for the whole session (verified against
 *   vibe-acp 3.1.5: it does not change with the model), so a tile caps its own
 *   provider maximum at it — `min(modelMax, sessionWindow)`. A 262K model still reads
 *   262K; a 1M model in a 400K session reads 400K, which is the wall the session hits.
 * - With no session report yet (a draft, or before the first `usage_update`), the tile
 *   shows the provider maximum and says so (`windowSource: 'model-max'`), and the vial
 *   shows the same number marked as the model limit.
 *
 * Duplicates: the session can advertise the same model twice (catalogue id
 * `deepseek-v4-1-flash-1017` and `config.toml` alias `deepseek-flash` are both
 * selectable values). Both stay pickable — they are separate wire values — but the
 * alias tile is annotated (`aliasOf`) so the grid never looks like it lost or doubled a
 * model by accident.
 */
export function buildPickerModels(
  models: ThreadModels,
  catalog: ModelCatalogEntry[],
  sessionWindow: number | null = null,
): PickerModel[] {
  return models.availableModels.map((model) => {
    const entry = findEntry(catalog, model.modelId)
    const modelMaxWindow = entry?.contextWindow ?? null
    const effectiveWindow =
      sessionWindow !== null && sessionWindow > 0
        ? modelMaxWindow === null
          ? sessionWindow
          : Math.min(modelMaxWindow, sessionWindow)
        : modelMaxWindow
    const canonical = entry?.modelId ?? null
    return {
      id: model.modelId,
      name: model.name,
      modelMaxWindow,
      contextWindow: effectiveWindow,
      windowSource:
        effectiveWindow === null ? null : sessionWindow !== null && sessionWindow > 0 ? 'session' : 'model-max',
      // The session advertised this model under a secondary name: same model, other
      // wire value. Null when the option value IS the catalogue id.
      aliasOf: canonical !== null && canonical !== model.modelId ? canonical : null,
      family: familyOf(model.modelId, model.name),
      current: model.modelId === models.currentModelId,
    }
  })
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

/**
 * A context window as a tile caption: `1M`, `400K`, `262K`. Decimal (10^6 / 10^3), not
 * binary: token budgets are decimal numbers in both sources — `auto_compact_threshold`
 * 400_000 and `max_context_length` 1_000_000 — so a binary division would render the
 * same nominal "1M" as 977K next to 1M and invent a difference that is not there.
 * Null when nothing is known: a tile with no caption still picks.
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
 * The caption plus its provenance, for the tile's tooltip and the well's detail line:
 * `400K · session window` vs `1M · model max`.
 */
export function describeContextWindow(
  tokens: number | null,
  source: 'session' | 'model-max' | null,
): string | null {
  const caption = formatContextWindow(tokens)
  if (caption === null) return null
  return source === 'model-max' ? `${caption} max` : caption
}
