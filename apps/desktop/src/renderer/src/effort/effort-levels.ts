import type { ModelCatalogEntry } from '../../../shared/ipc'
import { findEntry } from '../model-picker/catalog-merge'

/**
 * The composer's reasoning-effort axis (V5): the session's `thinking` select turned
 * into listbox rows.
 *
 * Two sources, same division of labour V2 uses for models:
 *
 * - The SESSION (`configOptions[id="thinking"]`) is the authority for which levels
 *   exist, what they are called, and which one is current. A change goes through
 *   `session/set_config_option {configId: 'thinking'}` — the only setter the agent
 *   accepts (`session/set_model` is gone, and effort never had a dedicated method).
 * - The on-disk CATALOGUE only annotates: a model's own `parameters.reasoning` says
 *   which of those levels IT takes (the Mistral client, for instance, accepts
 *   `off/low/medium/high/xhigh/max/minimal` while a session may advertise a subset).
 *   A level the session advertises but the current model does not list stays
 *   SELECTABLE — it is still a wire value the session offered — but it says so.
 *
 * Nothing here throws on a stale or missing catalogue: `reasoning: []` means "not
 * known", never "no levels", so the rows simply carry no annotation.
 */

/** One `thinking` option as the session advertises it. */
export interface EffortOption {
  value: string
  name?: string
}

export interface EffortLevel {
  /** What `session/set_config_option {configId: 'thinking'}` carries. */
  value: string
  /** Display label: the agent's own `name`, else a readable form of the value. */
  label: string
  /** Whether this is the session's current level. */
  current: boolean
  /**
   * Whether the current MODEL's catalogue entry lists this level. `null` when the
   * catalogue says nothing about the model, so the row makes no claim either way.
   */
  supported: boolean | null
  /** Position in the advertised list, for the segmented meter (0 = weakest). */
  rank: number
}

/**
 * Values whose title-case reads wrong. The donor's ladder is
 * `off/low/medium/high/xhigh/max/minimal`; `Xhigh` is not a word.
 */
const LABEL_OVERRIDES: Record<string, string> = {
  xhigh: 'Extra high',
  minimal: 'Minimal',
}

/** `low` -> `Low`, `xhigh` -> `Extra high`; empty input stays empty. */
export function effortLabel(value: string): string {
  const override = LABEL_OVERRIDES[value.toLowerCase()]
  if (override) return override
  return value.length === 0 ? value : value[0].toUpperCase() + value.slice(1)
}

/**
 * The rows for the panel, in the order the session advertised them — the agent's
 * order IS the effort ladder, so re-sorting would misrepresent it.
 */
export function buildEffortLevels(
  options: readonly EffortOption[],
  current: string,
  modelLevels: readonly string[] = [],
): EffortLevel[] {
  const listed = new Set(modelLevels.map((level) => level.toLowerCase()))
  const known = listed.size > 0
  return options.map((option, rank) => ({
    value: option.value,
    label: option.name ?? effortLabel(option.value),
    current: option.value === current,
    supported: known ? listed.has(option.value.toLowerCase()) : null,
    rank,
  }))
}

/**
 * The chip's text: the current level's label, or a readable form of the raw value
 * when the session's list does not contain it (an agent that changed its ladder
 * mid-session), or an em dash when there is nothing at all.
 */
export function currentEffortLabel(options: readonly EffortOption[], current: string): string {
  if (current.length === 0) return '—'
  return options.find((option) => option.value === current)?.name ?? effortLabel(current)
}

/**
 * The levels the current model's catalogue entry accepts, or `null` when nothing
 * on disk states them. Read through V2's join so a session option that is a
 * `config.toml` ALIAS (`deepseek-flash`) still finds its catalogue entry
 * (`deepseek-v4-1-flash-1017`) — the same id-or-alias rule the model rows use.
 */
export function modelEffortLevels(
  catalog: readonly ModelCatalogEntry[],
  modelId: string | null,
): string[] | null {
  if (!modelId) return null
  const reasoning = findEntry([...catalog], modelId)?.reasoning ?? []
  return reasoning.length > 0 ? reasoning : null
}

/**
 * The panel's header caption. The session's list and the model's list can differ,
 * and the header has to say which one the rows annotate — mirroring the model
 * dropdown's "model maximums / session window" ruling.
 */
export function effortCaption(modelLevels: readonly string[] | null): string {
  return modelLevels === null ? 'session levels' : modelLevels.join(' · ')
}
