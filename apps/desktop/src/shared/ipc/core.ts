/**
 * Core domain of the shared IPC contract: Vibe detection, the Workspace directory
 * picker, and the warm-agent lifecycle (start / open / stop / active / evict) plus the
 * streamed ACP event channel — with the agent/session/connection payload shapes those
 * carry. Keep this file free of Node/DOM imports so both sides can consume it.
 */
import type { AuthMethod } from './auth'
import type { SessionHostSelection } from './hosts'

/** The core channel entries, merged into the single `IPC` const in `./index`. */
export const coreChannels = {
  /** Detect whether `vibe` / `vibe-acp` are installed and reachable. */
  detectVibe: 'vibe:detect',
  /** Check PyPI for a newer `mistral-vibe` release than the installed CLI. */
  checkVibeUpdate: 'vibe:check-update',
  /** Open a native directory picker to choose a Workspace. */
  openWorkspaceDialog: 'workspace:open-dialog',
  /** Start a Workspace agent, run the ACP handshake, and open a Thread. */
  startThread: 'thread:start',
  /** Open a Thread on an already-started agent (after sign-in / re-auth). */
  openThread: 'thread:open',
  /** Stop / dispose a Workspace agent (and its Threads). */
  stopAgent: 'agent:stop',
  /**
   * Renderer -> main: the agentId of the currently SELECTED (on-screen) Workspace,
   * or null when none is connected/selected (TB5 #50). Main protects this agent
   * from idle/cap eviction so the Workspace the user is looking at is never
   * evicted out from under them.
   */
  setActiveAgent: 'agent:set-active',
  /** Main -> renderer: agents the pool just EVICTED (TB5 #50) — see {@link AgentEvictedEvent}. */
  agentEvicted: 'agent:evicted',
  /** Main -> renderer: streamed ACP event tagged by the owning agent — see {@link AcpEvent}. */
  acpEvent: 'acp:event',
  /** Main -> renderer: a native application-menu item the renderer must act on — see {@link MenuActionEvent}. */
  menuAction: 'menu:action',
  /**
   * Read the Remote control listener's state (Settings card): whether it is on,
   * the URL a phone opens, and the per-install token — see
   * {@link RemoteControlStatus}. Off by default.
   */
  remoteControlStatus: 'remote-control:status',
  /**
   * Turn the Remote control listener on/off. This is the ONLY activation: nothing
   * else binds the port, so the app never exposes an endpoint behind the user's
   * back (session-stage phase 3).
   */
  remoteControlSetEnabled: 'remote-control:set-enabled',
} as const

export interface VibeDetectResult {
  vibeFound: boolean
  vibeAcpFound: boolean
  vibeVersion: string | null
  /** Resolved absolute path to the vibe-acp binary, when found. */
  vibeAcpPath: string | null
  error: string | null
}

export interface CheckVibeUpdateArgs {
  /** The raw `vibe --version` line from {@link VibeDetectResult.vibeVersion} (e.g. `vibe 2.18.4`). */
  vibeVersion: string | null
}

/**
 * Result of the PyPI update check. The comparison happens in main (the same
 * `pypi.org` source Vibe's own update notifier queries); the renderer only renders.
 * Best-effort like detection: a failed check sets `error`, never throws.
 */
export interface VibeUpdateResult {
  /** Installed version parsed out of the `vibe --version` line, e.g. `2.18.4`. */
  installedVersion: string | null
  /** Latest release on PyPI, e.g. `2.19.0`. */
  latestVersion: string | null
  updateAvailable: boolean
  error: string | null
}

/** A selectable agent mode from `session/new` (e.g. `ask`, `plan`). */
export interface AcpMode {
  id: string
  name: string
  description?: string
}

/**
 * A selectable model. Sourced from `session/new`'s `configOptions[id="model"]` at
 * vibe-acp 2.24.1 (`modelId` = the option's `value`); the top-level `models` block
 * it used to come from is gone (#427, acp-capture §14.0).
 */
export interface AcpModel {
  modelId: string
  name: string
}

export interface ThreadModes {
  currentModeId: string
  availableModes: AcpMode[]
}

export interface ThreadModels {
  currentModelId: string
  availableModels: AcpModel[]
}

/**
 * The reasoning-effort axis (#66), surfaced from `session/new`'s `thinking`
 * configOption (acp-capture §10) — a select of `off`/`low`/`medium`/`high`/`max`.
 * Distinct from Mode/Model: it has no dedicated method, so a change goes through
 * the generic `session/set_config_option` with `configId: 'thinking'`. Each option
 * carries a `value`; `name` is the display label when the agent provides one.
 */
export interface ThreadReasoningEffort {
  current: string
  options: { value: string; name?: string }[]
}

/**
 * A Thread's full agent-controls bundle (#66 axes, #70 per-Thread): the current
 * values + options for Mode / Model / Reasoning effort, as a session reports them
 * from `session/new` (a fresh mint) or `session/load` (a resume). Each axis is null
 * when the agent advertises none. Carried to the renderer on `thread:bound` so EVERY
 * live Thread sources its OWN controls, keyed by its `threadId` — not the single
 * connect-time Thread's values (the #66 limitation this removes).
 */
export interface ThreadAgentControls {
  modes: ThreadModes | null
  models: ThreadModels | null
  reasoningEffort: ThreadReasoningEffort | null
}

/** A connected Thread, mapped onto the ACP `sessionId` from `session/new`. */
export interface ThreadInfo {
  /** The ACP session id this Thread is bound to (debug-visible only). */
  sessionId: string
  /** Title placeholder, when the agent provides one. */
  title: string | null
  modes: ThreadModes | null
  models: ThreadModels | null
  /** The `thinking` configOption (#66) — null when the agent advertises none. */
  reasoningEffort: ThreadReasoningEffort | null
}

export interface StartThreadArgs {
  /**
   * The Workspace the agent should operate in: an absolute LOCAL path, or — with an
   * `ssh` `sessionHost` — the REMOTE directory (the path the remote agent sees, which
   * need not exist on this machine at all). See {@link SessionHostSelection}.
   */
  workspaceDir: string
  /**
   * Where the agent runs (docs/specs/session-stage.md, phase 2). Absent or `local`
   * means "on this machine", exactly as before this field existed. For `ssh`, main
   * composes the Workspace's synthetic `ssh://<hostId>/<remoteDir>` key from
   * `sessionHost.hostId` + `workspaceDir` (see shared/ssh-workspace.ts) and persists
   * THAT, so a remote Workspace never collides with a local directory of the same name.
   */
  sessionHost?: SessionHostSelection
  /**
   * Continue an existing persisted Thread from the cold launch list (TB4 #33).
   * When set, `startThread` spawns + starts the agent and records the Workspace as
   * usual, but opens NO new Thread (no `session/new`, no extra record) — it seeds
   * the connection with THIS Thread's stored `sessionId` cursor instead, so the
   * first prompt drives the lazy `session/load` resume. Falls back to opening a
   * fresh Thread when the record can't be found (degraded / no store).
   */
  continueThreadId?: string
}

/** Open a Thread on an agent already started + signed in (after sign-in / re-auth). */
export interface OpenThreadArgs {
  /** Id of the started Workspace agent to open a Thread on. */
  agentId: string
}

/** A Thread plus the Workspace agent that hosts it. */
export interface ThreadConnection extends Omit<ThreadInfo, 'sessionId'> {
  /**
   * The bound ACP session, or `null` for a continued/draft Thread whose session
   * binds lazily on first prompt (TB4 #33): a continue-start seeds this from the
   * stored cursor (which may be null for a never-prompted draft).
   */
  sessionId: string | null
  /** Id of the Workspace agent (one `vibe-acp` process) in main. */
  agentId: string
  workspaceDir: string
  /** Our durable, minted Thread id (TB5) — distinct from the ACP `sessionId`. */
  threadId: string
  /** Our minted Workspace id (TB5) — the key drafts/binds are recorded under. */
  workspaceId: string
  /** Whether sign-out is available — drives the connected signed-in indicator. */
  signOutAvailable: boolean
  /** Advertised sign-in methods, kept so sign-out can route back to the panel. */
  authMethods: AuthMethod[]
}

export type StartThreadResult =
  | { ok: true; thread: ThreadConnection }
  // Detected (via `_auth/status`) that the user is not signed in: the agent is
  // up and registered under `agentId` so the sign-in flow (#12) can drive it,
  // but no Thread was opened. `authMethods` feeds the sign-in panel's label.
  | { ok: false; kind: 'not-signed-in'; agentId: string; workspaceDir: string; authMethods: AuthMethod[] }
  | { ok: false; kind: 'error'; error: string; hint: string | null }

/**
 * A native application-menu action that must be fulfilled by the renderer (the
 * t3code `dispatchMenuAction` shape): main owns the menu bar but not the views,
 * so items like "Settings…" broadcast an action and the renderer routes it
 * through its own navigation. A union so future menu items extend it typed.
 */
export interface MenuActionEvent {
  action: 'open-settings'
}

export interface AcpEvent {
  /** Id of the Workspace agent the payload came from. */
  agentId: string
  /** Raw ACP / JSON-RPC payload (or a serialized child lifecycle event). */
  payload: unknown
}

/**
 * Main -> renderer notice that the pool evicted one or more warm agents (TB5 #50,
 * idle/cap policy): the renderer resets each agent's Workspace connection to a
 * re-warmable state so the next select lazily re-connects (history intact from the
 * store, no user-visible error). By contract these are never the selected/streaming
 * Workspace, so nothing vanishes mid-use. Carries the agentIds (the renderer keys its
 * connections by Workspace but each connection holds its agentId) so it can drop
 * exactly the dead ones.
 */
export interface AgentEvictedEvent {
  agentIds: string[]
}

/**
 * Which network a Remote control address sits on (session-stage phase 3). The
 * page is reachable two ways and the Settings card must say which is which:
 * a plain LAN IPv4 (trusted Wi-Fi only) and a 100.64.0.0/10 Tailscale address
 * (the recommended path — the tailnet is already authenticated and encrypted).
 */
export type RemoteControlAddressKind = 'lan' | 'tailscale'

/** One origin the phone page answers on while the listener runs. */
export interface RemoteControlAddress {
  /** The full page URL, token included — exactly what to type on the phone. */
  url: string
  /** The bare IPv4 the address belongs to (the sort/dedupe key). */
  host: string
  kind: RemoteControlAddressKind
}

/**
 * The Remote control listener, as Settings sees it (session-stage phase 3).
 *
 * Enabling this is a deliberate, visible act: main binds `0.0.0.0` ONLY while
 * `enabled`, defaults to off on a fresh install, and the URL + token are only
 * ever shown here (never logged, never pushed anywhere else).
 */
export interface RemoteControlStatus {
  /** Whether the listener is actually bound right now. */
  enabled: boolean
  /** The first reachable origin, or null while disabled — what the card headlines. */
  url: string | null
  /**
   * The per-install token, sent by the page as `?token=` (the page) or an
   * `Authorization: Bearer` header (the JSON routes). 32 random bytes, minted
   * once and persisted with the rest of main's small state.
   */
  token: string
  /** Every LAN/Tailscale IPv4 the listener answers on, in display order. */
  addresses: RemoteControlAddress[]
  /** The listening port. Fixed per install (see `remote-control/server.ts` for why). */
  port: number
  /** Why enabling failed (port already in use, …), or null when all is well. */
  error: string | null
}
