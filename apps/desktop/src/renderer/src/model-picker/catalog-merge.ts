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
 */
export function buildPickerModels(
  models: ThreadModels,
  catalog: ModelCatalogEntry[],
): PickerModel[] {
  return models.availableModels.map((model) => {
    const entry = findEntry(catalog, model.modelId)
    return {
      id: model.modelId,
      name: model.name,
      contextWindow: entry?.contextWindow ?? null,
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

/**
 * A context window as a tile caption: `1M`, `256K`. Base-1024, because
 * `max_context_length` is a token count and a million-token window is 2^20 — the
 * same "512K" convention the donor's vial uses. Null when the catalogue said nothing.
 */
export function formatContextWindow(tokens: number | null): string | null {
  if (!tokens || tokens <= 0) return null
  if (tokens >= 1024 * 1024) {
    const millions = tokens / (1024 * 1024)
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`
  }
  if (tokens >= 1024) return `${Math.round(tokens / 1024)}K`
  return String(tokens)
}
