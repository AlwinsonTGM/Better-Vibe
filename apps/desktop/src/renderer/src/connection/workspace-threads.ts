import type { ThreadAgentControls, ThreadConfigAxis } from '../../../shared/ipc'
import {
  isAdvertisedThreadControlValue,
  validatedThreadControlChanges,
} from '../../../shared/thread-control-intent'

/**
 * Per-Workspace, per-session Thread state (ADR-0006, TB3 #48) — lifted OUT of
 * `ConnectedWorkspace` so the sidebar (and the nav reducer) is the single source
 * of truth for selection and live-state, and `ConnectedWorkspace` becomes a
 * controlled outlet. The warm pool keeps several Workspaces live at once, so this
 * is keyed by `workspaceId`, mirroring the connection registry.
 *
 * Per Workspace we track exactly what `ConnectedWorkspace` used to own internally:
 * - `live`: which Threads are hosted on THIS session's agent (the auto-opened
 *   Thread + drafts/continued Threads) — the source of truth for live-vs-cold
 *   routing (mirrors `routeThreadSelection`), NOT a stale persisted `sessionId`.
 * - `bound`: sessions minted this session (threadId -> sessionId), so switching
 *   away from a just-bound draft and back re-seeds it instead of re-minting.
 * - `active`: the Thread this Workspace is currently showing. Lifted so a
 *   BACKGROUND (hidden) Workspace keeps its in-flight Thread mounted/streaming
 *   while the user looks elsewhere — the keep-mounted outlet renders `active`.
 * - `config`: each live Thread's OWN agent-controls (#70), keyed by `threadId`.
 *   The home migrated here from the single connect-time `ThreadConnection` (#66
 *   sourced ALL Threads' picker from one Thread's values) — seeded per Thread on
 *   `connect` (the primary) and `bind` (drafts/continued), and updated
 *   OPTIMISTICALLY per Thread on a `set-config` (a change emits no notification,
 *   ADR-0007). So EVERY live Thread shows + changes its own Mode/Model/effort.
 * - `selected`: the user's last EXPLICIT pick per Thread per axis (#72), recorded
 *   only on a CONFIRMED change (IPC `{ok:true}`) — the in-memory cache that lets a
 *   resumed Thread come back to the user's choice. Vibe resets Mode to `default` on
 *   `session/load` (acp-capture §10), so a Thread whose session is lost (idle-evicted
 *   + re-warmed per TB5, or a cold continue) and resumed would silently revert. We
 *   re-assert `selected` after the resume's `bind`. CRITICAL: unlike `config`, this
 *   SURVIVES a `connect`-reset, so a re-warm keeps the cache (ADR-0007 keeps it OUT of
 *   the durable store, so a cold app-restart reopen has none — accepted/out of scope).
 *
 * V6 (parallel sessions) adds `panes`: the 1–2 Threads on screen, LEFT TO RIGHT.
 * `active` is the FOCUSED one and is always IN `panes`; a live Thread outside
 * `panes` is tab-only (the strip lists it, clicking it loads it into the focused
 * pane). The slot ORDER never follows focus — focusing the right-hand pane must not
 * swap the two conversations under the user's eyes.
 *
 * A pure reducer + derivation (no React, no IPC), like the nav/connection reducers.
 */
export interface WorkspaceThreadState {
  live: ReadonlySet<string>
  bound: Readonly<Record<string, string>>
  active: string
  /**
   * The on-screen pane slots, left to right: one entry normally, two in split view.
   * Every entry is a live Thread; `active` is one of them. Capped at
   * {@link MAX_PANES} — more than two side-by-side columns is unreadable at this
   * window size, so the third open Thread becomes a tab only (V6's ruling).
   */
  panes: readonly string[]
  config: Readonly<Record<string, ThreadAgentControls>>
  selected: Readonly<Record<string, Partial<Record<ThreadConfigAxis, string>>>>
}

/** How many conversation panes can be on screen at once (1 = no split). */
export const MAX_PANES = 2

export type WorkspaceThreadsState = Readonly<Record<string, WorkspaceThreadState>>

export type WorkspaceThreadsAction =
  // A Workspace (re)connected: reset its live-state to the agent's auto-opened
  // Thread. Fired once per connection — a reconnect (new agent) deliberately drops
  // the prior session's drafts (their sessions died with the old process). Carries
  // the connect-time Thread's controls (#70) so its picker is seeded up front.
  | {
      type: 'connect'
      workspaceId: string
      threadId: string
      sessionId: string | null
      controls: ThreadAgentControls | null
    }
  // A draft was minted or a cold Thread continued: host it live and make it active.
  // It takes the FOCUSED pane slot, so a split view keeps its other column.
  | { type: 'open'; workspaceId: string; threadId: string }
  // Switch which Thread the Workspace is showing (kept mounted when backgrounded):
  // focus the pane already holding it, else load it into the focused pane.
  | { type: 'select'; workspaceId: string; threadId: string }
  // Split view (V6): show `threadId` in the SECOND pane and focus it, hosting it
  // live (a draft minted for the split arrives this way). A no-op when it is
  // already the only pane's Thread — a column cannot show the same Thread twice.
  | { type: 'split'; workspaceId: string; threadId: string }
  // Collapse a split view onto the FOCUSED pane (the Thread the user is typing in).
  | { type: 'unsplit'; workspaceId: string }
  // Split-view affordance (V7): put `threadId` in the column the user is NOT focused
  // in — the far half of an existing split, or the new second column when there is
  // only one. The focused column keeps what it shows, so the conversation being typed
  // into never moves; the Thread that WAS in the other column stays open as a tab.
  // A Thread already on screen is a no-op: a column cannot show it twice, and there is
  // nothing left to open.
  | { type: 'open-in-other-pane'; workspaceId: string; threadId: string }
  // A draft's first prompt bound its session (`thread:bound`) — host it live without
  // changing `active`, record the session, and seed THIS Thread's controls (#70) from
  // the bind payload (null on a reuse — keep what's there, don't clobber with null).
  | {
      type: 'bind'
      workspaceId: string
      threadId: string
      sessionId: string
      controls: ThreadAgentControls | null
    }
  // A live Thread was deleted (TB6): drop it from the live set + its bound session
  // + its config entry.
  | { type: 'remove'; workspaceId: string; threadId: string }
  // A whole Workspace was removed ("Remove project"): drop its ENTIRE live-state
  // entry (live set, bound sessions, active, config, selection cache). Idempotent —
  // a Workspace never connected this session has no entry, so this returns the SAME
  // ref and drives no re-render.
  | { type: 'remove-workspace'; workspaceId: string }
  // Optimistically reflect a per-Thread agent-control change (#70, ADR-0007): a
  // change emits no notification, so the renderer updates THIS Thread's displayed
  // current value the instant the user picks, then reverts (re-dispatching the prior
  // value) on an IPC failure. Keyed by `threadId` so a sibling Thread is untouched.
  | { type: 'set-config'; workspaceId: string; threadId: string; axis: ThreadConfigAxis; value: string }
  // Record the user's last EXPLICIT pick for a Thread's axis (#72), dispatched ONLY
  // after the change's IPC confirms (`{ok:true}`) — never on the optimistic display
  // update or a revert. This is the cache re-asserted after a resume; it survives a
  // `connect`-reset (a re-warm keeps it), so it lives apart from `config`.
  | { type: 'cache-selection'; workspaceId: string; threadId: string; axis: ThreadConfigAxis; value: string }

export const initialWorkspaceThreads: WorkspaceThreadsState = {}

export function workspaceThreadsReducer(
  state: WorkspaceThreadsState,
  action: WorkspaceThreadsAction,
): WorkspaceThreadsState {
  switch (action.type) {
    case 'connect': {
      // A reconnect (new agent) deliberately drops the prior session's live/bound/
      // active/config — those died with the old process. But the per-Thread selection
      // cache (#72) PERSISTS: a re-warm after eviction (TB5) must keep the user's last
      // pick so it can be re-asserted once the resumed session reports its (default)
      // values. `connect` is the only action that would otherwise wipe `selected`.
      const cur = state[action.workspaceId]
      return {
        ...state,
        [action.workspaceId]: {
          live: new Set([action.threadId]),
          bound: action.sessionId ? { [action.threadId]: action.sessionId } : {},
          active: action.threadId,
          panes: [action.threadId],
          config: action.controls ? { [action.threadId]: action.controls } : {},
          selected: cur?.selected ?? {},
        },
      }
    }
    case 'open': {
      const cur = state[action.workspaceId]
      if (!cur) return state
      const live = new Set(cur.live)
      live.add(action.threadId)
      const placed = placeInFocusedPane(cur, action.threadId)
      return { ...state, [action.workspaceId]: { ...cur, live, ...placed } }
    }
    case 'select': {
      const cur = state[action.workspaceId]
      if (!cur) return state
      const placed = placeInFocusedPane(cur, action.threadId)
      // Same-ref discipline: focusing the Thread that already has the focused slot
      // must not churn the reducer (a sidebar re-click, a redundant connect re-select).
      if (placed.active === cur.active && placed.panes === cur.panes) return state
      return { ...state, [action.workspaceId]: { ...cur, ...placed } }
    }
    case 'split': {
      const cur = state[action.workspaceId]
      if (!cur) return state
      // Nothing to split FROM: a Workspace with no column (see `remove`) has no left
      // half, so a "split" here would produce a duplicated or `undefined` slot.
      if (cur.panes.length === 0) return state
      // A column cannot show the Thread the OTHER column shows, and a one-slot
      // layout cannot duplicate its only Thread into a second column.
      if (cur.panes.length === 1 && cur.panes[0] === action.threadId) return state
      const live = cur.live.has(action.threadId)
        ? cur.live
        : new Set([...cur.live, action.threadId])
      // Left column stays put; the split always occupies the RIGHT slot.
      const panes = [cur.panes[0], action.threadId]
      return { ...state, [action.workspaceId]: { ...cur, live, panes, active: action.threadId } }
    }
    case 'unsplit': {
      const cur = state[action.workspaceId]
      if (!cur || cur.panes.length < MAX_PANES) return state
      // Collapse onto the FOCUSED pane: the one the user is typing in survives.
      return { ...state, [action.workspaceId]: { ...cur, panes: [cur.active] } }
    }
    case 'open-in-other-pane': {
      const cur = state[action.workspaceId]
      if (!cur) return state
      // Nothing to split FROM (see `split`), and a Thread already in a column has
      // nowhere to go — open it twice and the same session would have two composers.
      if (cur.panes.length === 0 || cur.panes.includes(action.threadId)) return state
      const live = cur.live.has(action.threadId)
        ? cur.live
        : new Set([...cur.live, action.threadId])
      // One column: the Thread becomes the second, beside the one already there. A
      // split: it replaces the column that is NOT focused, so the conversation the
      // user is working in keeps its place (unlike `split`, which always rebuilds
      // around the LEFT column and would overwrite the focused right one).
      const target = cur.panes.length === 1 ? -1 : cur.panes[0] === cur.active ? 1 : 0
      const panes =
        target === -1
          ? [cur.panes[0], action.threadId]
          : cur.panes.map((pane, slot) => (slot === target ? action.threadId : pane))
      return { ...state, [action.workspaceId]: { ...cur, live, panes, active: action.threadId } }
    }
    case 'bind': {
      const cur = state[action.workspaceId]
      if (!cur) return state
      const liveUnchanged = cur.live.has(action.threadId)
      const live = liveUnchanged ? cur.live : new Set([...cur.live, action.threadId])
      const boundUnchanged = cur.bound[action.threadId] === action.sessionId
      // Seed this Thread's controls (#70) from the bind payload; a null payload
      // (reuse — no fresh result) leaves any existing entry untouched (no clobber).
      const config = action.controls
        ? { ...cur.config, [action.threadId]: action.controls }
        : cur.config
      if (liveUnchanged && boundUnchanged && config === cur.config) return state
      return {
        ...state,
        [action.workspaceId]: {
          ...cur,
          live,
          bound: boundUnchanged ? cur.bound : { ...cur.bound, [action.threadId]: action.sessionId },
          config,
        },
      }
    }
    case 'remove': {
      const cur = state[action.workspaceId]
      if (!cur || !cur.live.has(action.threadId)) return state
      const live = new Set(cur.live)
      live.delete(action.threadId)
      const bound = { ...cur.bound }
      delete bound[action.threadId]
      const config = { ...cur.config }
      delete config[action.threadId]
      const selected = { ...cur.selected }
      delete selected[action.threadId] // drop its cached picks too (#72)
      // A deleted Thread also leaves its pane slot. The FOCUSED pane falls back to
      // the surviving slot when there was a split; when it was the only pane the list
      // is left EMPTY on purpose (the column has nothing to show) and the caller's
      // paired `select` back to the connection's primary Thread refills it —
      // `placeInFocusedPane` opens a column when there is none, precisely so that
      // recovery cannot be a dead end.
      const panes = cur.panes.filter((pane) => pane !== action.threadId)
      const active = panes.includes(cur.active)
        ? cur.active
        : (panes[0] ?? cur.active)
      return { ...state, [action.workspaceId]: { ...cur, live, bound, config, selected, panes, active } }
    }
    case 'remove-workspace': {
      // Drop the removed Workspace's entire entry. Same-ref discipline: a Workspace
      // with no live-state (never connected this session) returns the SAME ref.
      if (!(action.workspaceId in state)) return state
      const next = { ...state }
      delete next[action.workspaceId]
      return next
    }
    case 'set-config': {
      // Optimistic per-Thread update (#70, ADR-0007). Same-ref-on-noop discipline:
      // no Workspace, no config entry for the Thread, an unadvertised axis, or an
      // unchanged value all return the SAME ref so a redundant pick (or a revert to
      // the value already shown) drives no re-render. Sibling Threads are untouched.
      const cur = state[action.workspaceId]
      const controls = cur?.config[action.threadId]
      if (!cur || !controls) return state
      const next = applyConfig(controls, action.axis, action.value)
      if (next === controls) return state
      return {
        ...state,
        [action.workspaceId]: { ...cur, config: { ...cur.config, [action.threadId]: next } },
      }
    }
    case 'cache-selection': {
      // Record a CONFIRMED pick (#72). Same-ref discipline: no Workspace, or the same
      // value already cached for this axis, returns the SAME ref so a redundant cache
      // can't churn the reducer. Unlike `set-config` this records even axes with no
      // seeded `config` — the cache is keyed only by the pick the IPC confirmed.
      const cur = state[action.workspaceId]
      if (!cur) return state
      const prev = cur.selected[action.threadId]
      if (prev?.[action.axis] === action.value) return state
      return {
        ...state,
        [action.workspaceId]: {
          ...cur,
          selected: { ...cur.selected, [action.threadId]: { ...prev, [action.axis]: action.value } },
        },
      }
    }
  }
}

/**
 * Show `threadId` in the FOCUSED pane slot (V6). Selecting is the one gesture that
 * either focuses an already-visible column or loads the clicked Thread into the
 * column the user is working in — it never reorders the layout, and never takes a
 * Thread away from the OTHER column (that would swap two conversations out from
 * under each other). Returns the `panes`/`active` pair to merge into the state, and
 * reuses the existing `panes` array on a pure focus change so a redundant select
 * keeps the same reference.
 */
function placeInFocusedPane(
  cur: WorkspaceThreadState,
  threadId: string,
): Pick<WorkspaceThreadState, 'panes' | 'active'> {
  if (cur.panes.includes(threadId)) return { panes: cur.panes, active: threadId }
  // An EMPTY slot list is a dead end — `map` over it stays empty, so no later select
  // could ever refill the column. `remove` can leave one behind (it drops the deleted
  // Thread's slot and does not invent a replacement), so the first select after it
  // opens the column instead of mapping nothing.
  if (cur.panes.length === 0) return { panes: [threadId], active: threadId }
  return { panes: cur.panes.map((pane) => (pane === cur.active ? threadId : pane)), active: threadId }
}

/**
 * Apply an agent-control change to a Thread's controls bundle (#70), returning a
 * NEW `ThreadAgentControls` with only the targeted nested current updated — or the
 * SAME ref when the axis isn't advertised (null) or the value is already current, so
 * a no-op pick can't churn the reducer. (Migrated from the per-Workspace #66 home in
 * `connections.ts`, now keyed per Thread.)
 */
function applyConfig(
  controls: ThreadAgentControls,
  axis: ThreadConfigAxis,
  value: string,
): ThreadAgentControls {
  switch (axis) {
    case 'mode':
      if (!controls.modes || controls.modes.currentModeId === value) return controls
      return { ...controls, modes: { ...controls.modes, currentModeId: value } }
    case 'model':
      if (!controls.models || controls.models.currentModelId === value) return controls
      return { ...controls, models: { ...controls.models, currentModelId: value } }
    case 'reasoningEffort':
      if (!controls.reasoningEffort || controls.reasoningEffort.current === value) return controls
      return { ...controls, reasoningEffort: { ...controls.reasoningEffort, current: value } }
  }
}

/** A Workspace's live-state, or null when it has never connected this session. */
export function workspaceThreadStateFor(
  state: WorkspaceThreadsState,
  workspaceId: string | null,
): WorkspaceThreadState | null {
  if (!workspaceId) return null
  return state[workspaceId] ?? null
}

/**
 * A Workspace's on-screen pane slots (1–2 Thread ids, left to right) — empty for a
 * Workspace with no live-state. App renders exactly these, in this order, and the
 * chrome bar's tab strip reads the same array, so the columns and the tabs can never
 * disagree about which sessions are visible or which one is focused (`active`).
 */
export function panesOf(
  state: WorkspaceThreadsState,
  workspaceId: string | null,
): readonly string[] {
  if (!workspaceId) return []
  return state[workspaceId]?.panes ?? []
}

/**
 * One live Thread's agent-controls (#70), or null when none are seeded for it yet —
 * a Thread whose session hasn't bound (a never-prompted draft), or a reopened Thread
 * before its first prompt resumes. App feeds this to the active Thread's picker so it
 * sources its OWN Mode/Model/effort.
 */
export function configFor(
  state: WorkspaceThreadsState,
  workspaceId: string | null,
  threadId: string,
): ThreadAgentControls | null {
  if (!workspaceId) return null
  return state[workspaceId]?.config[threadId] ?? null
}

/**
 * A draft's agent-controls bundle (#75): a New-thread draft has no `config` seeded
 * (its session binds only on the first prompt), so it can't read `configFor`. Instead
 * we project the CONNECTION's advertised option lists with each axis's current value
 * overlaid by the user's cached pre-pick (`selected`) when present, else the
 * connection's OWN connect-time current — the agent default (`default` / a model id /
 * `high`). The connection's current is never optimistically mutated (#70 moved that to
 * `config`), so a no-pick draft shows the TRUE defaults — display == the session the
 * first prompt will mint. Each axis is null when the agent advertises none. The cached
 * pick is the SAME `selected` cache `reassertAfterResume` re-asserts once the draft
 * binds (#72), so the pre-pick applies exactly once on bind — no second apply path.
 */
export function draftControls(
  connectionControls: ThreadAgentControls,
  selected: Partial<Record<ThreadConfigAxis, string>>,
): ThreadAgentControls {
  const { modes, models, reasoningEffort } = connectionControls
  const mode =
    selected.mode && isAdvertisedThreadControlValue(connectionControls, 'mode', selected.mode)
      ? selected.mode
      : modes?.currentModeId
  const model =
    selected.model && isAdvertisedThreadControlValue(connectionControls, 'model', selected.model)
      ? selected.model
      : models?.currentModelId
  const effort =
    selected.reasoningEffort &&
    isAdvertisedThreadControlValue(
      connectionControls,
      'reasoningEffort',
      selected.reasoningEffort,
    )
      ? selected.reasoningEffort
      : reasoningEffort?.current
  return {
    modes: modes && mode ? { ...modes, currentModeId: mode } : null,
    models: models && model ? { ...models, currentModelId: model } : null,
    reasoningEffort: reasoningEffort
      ? { ...reasoningEffort, current: effort ?? reasoningEffort.current }
      : null,
  }
}

/**
 * A Thread's CURRENT value for an agent-control axis (#70), or null when the axis
 * isn't advertised (or no controls are seeded). App reads this BEFORE an optimistic
 * `set-config` so it can revert to the prior value if the IPC change fails (ADR-0007).
 */
export function currentConfigValue(
  state: WorkspaceThreadsState,
  workspaceId: string,
  threadId: string,
  axis: ThreadConfigAxis,
): string | null {
  const controls = state[workspaceId]?.config[threadId]
  if (!controls) return null
  return boundConfigValue(controls, axis)
}

/**
 * A controls bundle's CURRENT value for an axis (#72) — the standalone read used both
 * by `currentConfigValue` (over the store) and by `reassertions`/the App re-assert
 * (over a freshly-`bound` payload, before it lands in the store). Null when the axis
 * isn't advertised.
 */
export function boundConfigValue(controls: ThreadAgentControls, axis: ThreadConfigAxis): string | null {
  switch (axis) {
    case 'mode':
      return controls.modes?.currentModeId ?? null
    case 'model':
      return controls.models?.currentModelId ?? null
    case 'reasoningEffort':
      return controls.reasoningEffort?.current ?? null
  }
}

/**
 * A Thread's cached EXPLICIT selections (#72), or an empty object when none — the
 * user's last confirmed pick per axis, surviving a `connect`-reset (re-warm). App
 * reads this after a resume's `bind` to decide what to re-assert.
 */
export function selectedFor(
  state: WorkspaceThreadsState,
  workspaceId: string | null,
  threadId: string,
): Partial<Record<ThreadConfigAxis, string>> {
  if (!workspaceId) return {}
  return state[workspaceId]?.selected[threadId] ?? {}
}

/**
 * The re-assertions a just-resumed Thread needs (#72): for each axis the user has a
 * cached `selected` for AND that the resumed session still ADVERTISES, emit
 * `{axis, value}` when it DIFFERS from the session's reported current (`bound`). A
 * resume resets Mode to `default` (acp-capture §10), so the user's prior non-default
 * pick differs and is re-asserted; an axis with no selection, one whose resumed value
 * already matches, or one the resumed session no longer advertises (`boundConfigValue`
 * null — there's no setter target) yields nothing. So a fresh mint (no cache) and a
 * faithful resume both no-op, and we never fire a doomed setter. Pure (no React, no IPC).
 */
export function reassertions(
  selected: Partial<Record<ThreadConfigAxis, string>>,
  bound: ThreadAgentControls,
): Array<{ axis: ThreadConfigAxis; value: string }> {
  return validatedThreadControlChanges(selected, bound)
}
