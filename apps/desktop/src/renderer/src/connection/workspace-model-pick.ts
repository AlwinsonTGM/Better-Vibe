/**
 * The per-Workspace last-CONFIRMED model pick — the restart half of the #72 selection cache
 * (v2's closing residue: "a model pick doesn't survive restart"). That cache lives in
 * renderer memory keyed by THREAD, so a restart drops every intent and the first bind
 * answers on the agent's configured default. This store lifts exactly ONE axis of it — the
 * model — into localStorage, keyed by the same `workspaceControlsKey` identity the
 * controls cache (#153) uses, so every Thread minted or resumed after a restart inherits
 * the pick as its standing model INTENT.
 *
 * APP-SCOPED on purpose. The alternative — writing the CLI's `config.toml`
 * `active_model` — would change the default of every OTHER Vibe surface on this machine;
 * the desktop app remembers only the picks made in it. A pick is written ONLY on a
 * CONFIRMED change (the never-on-optimistic, never-on-revert discipline of the `selected`
 * cache), and a stale pick is never forced anywhere: consumers seed it as intent, and the
 * existing validated apply paths (a draft's `controlIntent` → main's pending apply; the
 * bind path's `reassertions`) drop a model the session no longer advertises — so a pick
 * deleted from the agent self-heals at the next bind.
 *
 * Like workspace-controls-store (#153): a pure module over an INJECTED storage seam, so
 * reading never throws into a render and writing never throws from a bind.
 */

import type { ThreadConfigAxis } from '../../../shared/ipc'
import type { WorkspaceControlsStorage } from './workspace-controls-store'

/** The single localStorage key holding the `workspaceKey -> modelId` map. */
export const WORKSPACE_MODEL_PICK_STORAGE_KEY = 'vibe-mistro:workspace-model-pick:v1'

/** The storage seam, reused from the controls cache (#153): `window.localStorage` satisfies it. */
export type WorkspaceModelPickStorage = WorkspaceControlsStorage

/** The persisted shape: a workspace key -> its last-confirmed model id. */
type ModelPickMap = Record<string, string>

/**
 * Read + parse the map, tolerating everything: an unavailable storage, an absent key, a
 * parse error, or a non-object blob all yield an empty map. Never throws — a corrupt store
 * must not break a render or a bind.
 */
function readMap(storage: WorkspaceModelPickStorage | null | undefined): ModelPickMap {
  if (!storage) return {}
  let raw: string | null
  try {
    raw = storage.getItem(WORKSPACE_MODEL_PICK_STORAGE_KEY)
  } catch {
    return {}
  }
  if (raw === null) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    return parsed as ModelPickMap
  } catch {
    return {}
  }
}

/**
 * Persist the map best-effort: a quota/security exception is swallowed. When the map is
 * empty the whole key is REMOVED rather than stored as `'{}'`, so an emptied store leaves
 * no dangling blob behind.
 */
function writeMap(storage: WorkspaceModelPickStorage, map: ModelPickMap): void {
  try {
    if (Object.keys(map).length === 0) {
      storage.removeItem(WORKSPACE_MODEL_PICK_STORAGE_KEY)
      return
    }
    storage.setItem(WORKSPACE_MODEL_PICK_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Best-effort: a full/blocked storage must never throw from a confirmed pick.
  }
}

/**
 * The Workspace's persisted pick, or null when absent/empty — never throws. The value is
 * NOT checked against any model list here: lists live per ACP session, and the validated
 * apply paths are the ones that drop a stale pick (see the header note).
 */
export function getWorkspaceModelPick(
  storage: WorkspaceModelPickStorage | null | undefined,
  key: string,
): string | null {
  const value = readMap(storage)[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

/**
 * Remember a CONFIRMED model pick for a Workspace (patching just that key, leaving other
 * Workspaces intact). Best-effort; a store failure is a silent no-op (the pick just does
 * not survive the next restart).
 */
export function setWorkspaceModelPick(
  storage: WorkspaceModelPickStorage | null | undefined,
  key: string,
  modelId: string,
): void {
  if (!storage) return
  const map = readMap(storage)
  map[key] = modelId
  writeMap(storage, map)
}

/**
 * The seed decision, pure so it can be tested: the persisted pick stands in ONLY for a
 * Thread with no model INTENT of its own — a Thread whose user picked a model this session
 * keeps that pick (the per-Thread cache wins over the Workspace's memory), and a Workspace
 * with no persisted pick seeds nothing. The caller dispatches the result as a
 * `cache-selection`, i.e. through the SAME intent path a draft pre-pick (#75) takes.
 */
export function modelPickToSeed(
  selected: Partial<Record<ThreadConfigAxis, string>>,
  pick: string | null,
): string | null {
  return selected.model ? null : pick
}
