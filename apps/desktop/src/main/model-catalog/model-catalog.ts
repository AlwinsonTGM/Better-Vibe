import type { ModelCatalogEntry } from '../../shared/ipc'

/**
 * The on-disk half of the model catalogue (T3): `$VIBE_HOME/config.toml`'s
 * `[[models]]` entries + `$VIBE_HOME/model_catalog_cache.json`, merged into one
 * id/alias-addressable metadata list. PURE — file text in, entries out, so the fs
 * side (`register-ipc.ts`) is the only thing that touches disk.
 *
 * Why two files: neither alone is enough at vibe-acp 3.1.5.
 *
 * - `config.toml` `[[models]]` is where `max_context_length` is documented to live,
 *   but it records only what the USER configured (on a stock install: one entry),
 *   so keying the picker off it would show one tile for six selectable models.
 * - `model_catalog_cache.json` holds Vibe's cached provider catalogue — id, label,
 *   aliases, publisher, `max_context_length`, `parameters.reasoning` — for every
 *   model the account is offered. That is what fills the other five windows.
 *
 * Neither is a source of truth for the model LIST: that is the session's own
 * `configOptions[id="model"]`, joined onto this by id-or-alias in the renderer. Both
 * files are best-effort — a missing or mangled one just leaves fields null, because
 * a picker tile with no caption still picks.
 */

/** One `[[models]]` entry, as far as the picker cares. */
export interface ConfiguredModel {
  name: string | null
  /** The `--model` alias, i.e. exactly what a session's `model` option `value` is. */
  alias: string | null
  displayName: string | null
  maxContextLength: number | null
}

/** One model out of the cached provider catalogue. */
export interface CachedModel {
  id: string
  label: string | null
  aliases: string[]
  publisher: string | null
  maxContextLength: number | null
  reasoning: string[]
}

/** The two file bodies the merge reads. A file that could not be read is null. */
export interface ModelCatalogSources {
  configToml: string | null
  catalogCacheJson: string | null
}

/** Strip a TOML comment: a `#` outside a quoted string ends the line's content. */
function stripComment(line: string): string {
  let quote: '"' | "'" | null = null
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (quote) {
      if (ch === '\\' && quote === '"') i += 1
      else if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === '#') return line.slice(0, i)
  }
  return line
}

/**
 * A TOML scalar → its JS value, for the value types `[[models]]` uses. An unknown
 * shape (multiline string, array of tables, …) yields undefined and the key is
 * skipped: this is a narrow reader, not a TOML implementation.
 */
function parseScalar(raw: string): string | number | boolean | undefined {
  const value = raw.trim()
  if (value.length === 0) return undefined
  if (value.startsWith('"')) {
    const end = value.lastIndexOf('"')
    if (end <= 0) return undefined
    return value.slice(1, end).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
  }
  if (value.startsWith("'")) {
    const end = value.lastIndexOf("'")
    return end <= 0 ? undefined : value.slice(1, end)
  }
  if (value === 'true') return true
  if (value === 'false') return false
  const numeric = Number(value.replace(/_/g, ''))
  return Number.isFinite(numeric) ? numeric : undefined
}

/**
 * The `[[models]]` entries of a `config.toml`, in file order. Reads ONLY that block
 * (other tables, including `[tools.*]` and `[[mcp_servers]]`, are skipped wholesale),
 * so this never surfaces anything outside the model list — no secrets, no allowlists.
 */
export function parseConfiguredModels(toml: string): ConfiguredModel[] {
  const models: Record<string, string | number | boolean>[] = []
  let current: Record<string, string | number | boolean> | null = null
  for (const rawLine of toml.split(/\r?\n/)) {
    const line = stripComment(rawLine).trim()
    if (line.length === 0) continue
    if (line.startsWith('[[')) {
      // A new array-of-tables: only `[[models]]` is ours, anything else ends the block.
      current = line === '[[models]]' ? {} : null
      if (current) models.push(current)
      continue
    }
    if (line.startsWith('[')) {
      current = null
      continue
    }
    if (!current) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    const value = parseScalar(line.slice(eq + 1))
    if (key.length > 0 && value !== undefined) current[key] = value
  }
  return models.map((entry) => ({
    name: typeof entry.name === 'string' ? entry.name : null,
    alias: typeof entry.alias === 'string' ? entry.alias : null,
    displayName: typeof entry.display_name === 'string' ? entry.display_name : null,
    maxContextLength:
      typeof entry.max_context_length === 'number' && entry.max_context_length > 0
        ? entry.max_context_length
        : null,
  }))
}

/** A positive token count, or null — the only filter `max_context_length` needs. */
function asContextWindow(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : null
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

/**
 * The cached provider catalogue's models, taken from the freshest cache bucket (the
 * file is keyed by credential fingerprint, so several buckets can coexist — the
 * newest is the one matching the current login). Unparseable input yields `[]`.
 */
export function parseCachedCatalog(json: string): CachedModel[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return []
  }
  if (typeof parsed !== 'object' || parsed === null) return []
  let freshest: { storedAt: number; models: unknown[] } | null = null
  for (const bucket of Object.values(parsed as Record<string, unknown>)) {
    if (typeof bucket !== 'object' || bucket === null) continue
    const { stored_at_timestamp: storedAt, payload } = bucket as {
      stored_at_timestamp?: unknown
      payload?: unknown
    }
    if (typeof payload !== 'object' || payload === null) continue
    const models = (payload as { models?: unknown }).models
    if (!Array.isArray(models)) continue
    const stamp = typeof storedAt === 'number' ? storedAt : 0
    if (!freshest || stamp > freshest.storedAt) freshest = { storedAt: stamp, models }
  }
  if (!freshest) return []
  const models: CachedModel[] = []
  for (const raw of freshest.models) {
    if (typeof raw !== 'object' || raw === null) continue
    const model = raw as Record<string, unknown>
    if (typeof model.id !== 'string' || model.id.length === 0) continue
    const parameters = (model.parameters ?? {}) as { reasoning?: unknown }
    models.push({
      id: model.id,
      label: typeof model.label === 'string' ? model.label : null,
      aliases: asStringArray(model.aliases).filter((alias) => alias !== model.id),
      publisher: typeof model.publisher === 'string' ? model.publisher : null,
      maxContextLength: asContextWindow(model.max_context_length),
      reasoning: asStringArray(parameters.reasoning),
    })
  }
  return models
}

/** Does this entry answer to `key` (its id or one of its aliases)? */
function answersTo(entry: ModelCatalogEntry, key: string): boolean {
  return entry.modelId === key || entry.aliases.includes(key)
}

/**
 * Merge the two sources into one list. The cached catalogue comes first (it carries
 * the windows + reasoning levels), then each `config.toml` entry is folded in: it can
 * enrich an existing entry (matched by name or alias) or add one the cache has never
 * seen (a custom/local model the user wrote into `config.toml` by hand).
 *
 * `config.toml` wins on `display_name`/`max_context_length` because it is the user's
 * own statement about their model; the cache still supplies the reasoning levels,
 * which `config.toml` records only as a single per-model DEFAULT (`thinking`).
 */
export function mergeModelCatalog(sources: ModelCatalogSources): ModelCatalogEntry[] {
  const entries: ModelCatalogEntry[] = parseCachedCatalog(sources.catalogCacheJson ?? '').map(
    (model) => ({
      modelId: model.id,
      aliases: model.aliases,
      displayName: model.label,
      contextWindow: model.maxContextLength,
      publisher: model.publisher,
      reasoning: model.reasoning,
    }),
  )
  if (!sources.configToml) return entries

  for (const configured of parseConfiguredModels(sources.configToml)) {
    const keys = [configured.name, configured.alias].filter((k): k is string => !!k)
    if (keys.length === 0) continue
    const existing = entries.find((entry) => keys.some((key) => answersTo(entry, key)))
    if (existing) {
      if (configured.displayName) existing.displayName = configured.displayName
      if (configured.maxContextLength) existing.contextWindow = configured.maxContextLength
      // The alias must resolve even when the cache spelled the id differently.
      for (const key of keys) {
        if (key !== existing.modelId && !existing.aliases.includes(key)) existing.aliases.push(key)
      }
      continue
    }
    entries.push({
      // Prefer the alias: it is what a session's `model` option `value` carries.
      modelId: configured.alias ?? configured.name ?? keys[0],
      aliases: keys.filter((key) => key !== (configured.alias ?? configured.name)),
      displayName: configured.displayName,
      contextWindow: configured.maxContextLength,
      publisher: null,
      reasoning: [],
    })
  }
  return entries
}
