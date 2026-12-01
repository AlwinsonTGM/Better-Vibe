/**
 * The model-catalogue domain of the shared IPC contract (T3, the periodic model
 * picker): the per-model metadata an ACP session does NOT carry.
 *
 * The ACP surface (`session/new` → `configOptions[id="model"]`) is authoritative for
 * WHICH models a session can switch to, and it carries a display name per option —
 * but nothing else. Context window, publisher and reasoning levels live only on
 * disk, in `$VIBE_HOME`:
 *
 *  - `config.toml` `[[models]]` — the user's own model entries (name, alias,
 *    display_name, max_context_length, thinking). Sparse: it holds only what the
 *    user configured/overrode, so on a stock install it can be a single entry.
 *  - `model_catalog_cache.json` — Vibe's cached provider catalogue (id, label,
 *    aliases, publisher, max_context_length, parameters.reasoning) for every model
 *    the account is offered. This is where the rest of the windows come from.
 *
 * Main merges both and the renderer joins the result onto the session's option list
 * by id-or-alias; nothing here is a source of truth for the model LIST.
 *
 * Keep this file free of Node/DOM imports so both sides can consume it.
 */

/** The model-catalogue channel entries, merged into the single `IPC` const. */
export const modelCatalogChannels = {
  /** Read + merge the on-disk model metadata (no agent involved, never throws). */
  modelCatalogList: 'modelCatalog:list',
} as const

/** One model's on-disk metadata. Every field but `modelId` is best-effort. */
export interface ModelCatalogEntry {
  /** The model id — what a `model` config option's `value` (alias) resolves to. */
  modelId: string
  /** Other ids/aliases this entry is also reachable by (`config.toml` alias, catalogue aliases). */
  aliases: string[]
  displayName: string | null
  /** `max_context_length` in tokens, or null when neither file states one. */
  contextWindow: number | null
  publisher: string | null
  /** Thinking levels the model accepts (`low`/`high`/`max`, …); empty when unknown. */
  reasoning: string[]
}

/**
 * The `modelCatalog:list` reply. Always a result (never an error): a missing or
 * malformed file yields fewer entries, so the picker still renders the session's
 * own list with no captions rather than showing nothing.
 */
export interface ModelCatalogListResult {
  entries: ModelCatalogEntry[]
}
