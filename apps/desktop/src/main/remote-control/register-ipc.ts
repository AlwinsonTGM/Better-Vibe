import { BrowserWindow, ipcMain } from 'electron'
import { networkInterfaces } from 'node:os'
import { IPC, type RemoteControlStatus, type TranscriptEntry } from '../../shared/ipc'
import type { AgentPool } from '../agent-pool'
import type { AgentActivity } from '../agent-activity'
import { groupThreadsByWorkspace } from '../persistence/metadata-store'
import type { MetadataStoreApi } from '../persistence/metadata-store-api'
import type { TranscriptStoreApi } from '../persistence/transcript-store-api'
import { runPromptTurn, type PromptTurnDeps, type ThreadBoundSender } from '../prompt-turn'
import type { ThreadStatusChange, ThreadStatusTracker } from '../thread-status'
import type { WorkspaceAgent } from '../workspace-agent'
import { remoteControlAddresses } from './addresses'
import { toRemoteWorkspaces, transcriptItems } from './protocol'
import { DEFAULT_REMOTE_CONTROL_PORT, RemoteControlServer } from './server'
import { RemoteControlStore } from './token-store'
import pageHtml from './page/index.html?raw'

/**
 * The Remote control listener's main-process assembly (session-stage phase 3):
 * persistence, the server, the two IPC channels, and the send path.
 *
 * Everything decision-shaped lives elsewhere and is tested there — auth
 * (`auth.ts`), frames (`ws.ts`), the wire shapes (`protocol.ts`), the router and
 * the class (`server.ts`), classification (`addresses.ts`). This file is the
 * adapter: it is the only place that knows about Electron, the pool and the
 * stores, which is exactly the part that cannot be unit-tested and does not need
 * to be.
 *
 * SEND reuses `runPromptTurn` — the same turn the `sendPrompt` IPC handler runs,
 * with the same bookkeeping around it (activity protection, the per-Thread
 * streaming flag, the permission sweep at turn end). It is NOT a second prompt
 * path: what differs is only where the request came from and that `thread:bound`
 * goes to every window instead of one sender's. Anything the desktop can do to a
 * turn, this can; anything it cannot do (bind a Workspace that is not open,
 * touch Agent controls) stays out of reach.
 *
 * A send is refused when the Thread's Workspace is not warm on the desktop. That
 * is deliberate for v1: warming an agent from the phone would mint an `agentId`
 * no renderer has ever seen, so the desk could not adopt the turn it is now
 * hosting. Refusing with a sentence ("open it on the desktop first") is the
 * honest answer, and the seam is `pool.agentIdForWorkspace` — the day remote
 * warming is wanted, that is the one line to reconsider.
 */

/** The two event feeds main pushes into the listener (see `index.ts`'s wiring). */
export interface RemoteControlRelay {
  pushThreadStatus(change: ThreadStatusChange): void
  pushEntry(threadId: string, entry: TranscriptEntry): void
}

export interface RegisterRemoteControlDeps {
  /** `userData` — where the token + enabled flag live beside `theme.json`. */
  userDataDir: string
  /** The running bundle's version, for `/status` and the page footer. */
  version: string
  store: MetadataStoreApi
  transcript: TranscriptStoreApi
  threadStatus: ThreadStatusTracker
  pool: Pick<AgentPool<WorkspaceAgent>, 'get' | 'agentIdForWorkspace' | 'touch'>
  activity: Pick<AgentActivity, 'beginTurn' | 'endTurn'>
  /** The turn seam `runPromptTurn` needs — main's `MainDeps` satisfies it. */
  turn: PromptTurnDeps
  /** Push a status change to the desktop windows (`emitThreadStatus`). */
  emitStatus: (change: ThreadStatusChange | null) => void
}

/**
 * `thread:bound` for a turn that came from the phone. Broadcast, because every
 * window may be the one showing that Thread — and a window that is not simply
 * ignores it (the renderer filters `thread:bound` by `threadId`).
 */
const BROADCAST_SENDER: ThreadBoundSender = {
  isDestroyed: () => false,
  send: (channel, payload) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.webContents.isDestroyed()) win.webContents.send(channel, payload)
    }
  },
}

/** The service: state, the server, and the two operations Settings can perform. */
class RemoteControlService {
  private readonly store: RemoteControlStore
  private readonly server: RemoteControlServer
  private token = ''
  private enabled = false
  private error: string | null = null
  private ready: Promise<void> | null = null

  constructor(deps: RegisterRemoteControlDeps) {
    this.store = new RemoteControlStore(deps.userDataDir)
    this.server = new RemoteControlServer({
      // The token is read asynchronously on first use; until then the listener is
      // not bound and every route answers 401 (an empty expected token never
      // matches — see `tokensMatch`).
      token: '',
      version: deps.version,
      pageHtml,
      workspaces: () =>
        toRemoteWorkspaces(groupThreadsByWorkspace(deps.store.snapshot()), (threadId) =>
          deps.threadStatus.statusFor(threadId),
        ),
      transcript: (threadId) =>
        deps.transcript.read(threadId).then((entries) => transcriptItems(entries, Date.now())),
      send: (threadId, text) => sendRemotePrompt(deps, threadId, text),
    })
  }

  /**
   * Load the persisted state and, if the user left it enabled, bind again.
   *
   * Re-arming on launch is the point of persisting `enabled`: a listener the user
   * deliberately turned on should be there when they next look at their phone. It
   * is still not silent — settings row says it, the card shows the URL.
   */
  async restore(): Promise<void> {
    await this.ensureReady()
    if (!this.enabled) return
    try {
      const result = await this.server.start()
      if (!result.ok) {
        this.error = result.error
        console.error(`[remote-control] could not re-arm on launch: ${result.error}`)
      }
    } catch (cause) {
      // Nothing awaits this at launch, so an escape would be an unhandled rejection
      // in main's startup path — log it and stay off instead.
      this.error = 'Could not start the remote control server.'
      console.error('[remote-control] re-arm failed:', cause)
    }
  }

  async status(): Promise<RemoteControlStatus> {
    await this.ensureReady()
    return this.statusNow()
  }

  async setEnabled(enabled: boolean): Promise<RemoteControlStatus> {
    await this.ensureReady()
    this.error = null
    if (enabled) {
      const result = await this.server.start()
      this.enabled = result.ok
      if (!result.ok) this.error = result.error
    } else {
      await this.server.stop()
      this.enabled = false
    }
    // Persist AFTER the attempt, so a failed bind never leaves "enabled" on disk to
    // be re-armed (and fail again) on the next launch.
    if (this.token) await this.store.save({ token: this.token, enabled: this.enabled })
    return this.statusNow()
  }

  dispose(): void {
    void this.server.stop()
  }

  /** Mirror one Thread status change to the phone (a no-op when nobody is paired). */
  pushThreadStatus(change: ThreadStatusChange): void {
    this.server.pushThreadStatus(change)
  }

  /** Mirror one teed transcript entry to the phone. */
  pushEntry(threadId: string, entry: TranscriptEntry): void {
    this.server.pushEntry(threadId, entry)
  }

  private async ensureReady(): Promise<void> {
    this.ready ??= this.load()
    await this.ready
  }

  private async load(): Promise<void> {
    const state = await this.store.load()
    this.token = state.token
    this.enabled = state.enabled
    // The server reads the token per request through this field: reassign it once
    // loaded (the field lives on the instance, not a frozen option bag).
    this.server.setToken(state.token)
  }

  private statusNow(): RemoteControlStatus {
    const port = this.server.running ? this.server.port : DEFAULT_REMOTE_CONTROL_PORT
    const addresses = this.token ? remoteControlAddresses(networkInterfaces(), port, this.token) : []
    return {
      enabled: this.server.running,
      url: addresses[0]?.url ?? null,
      token: this.token,
      addresses,
      port,
      error: this.error,
    }
  }
}

/**
 * Send one prompt to an EXISTING Thread through the ordinary turn.
 *
 * The four bookkeeping signals around the turn are the same ones the `sendPrompt`
 * IPC handler emits (`pool.touch`/`activity.beginTurn`, the per-Thread streaming
 * flag, and the end-of-turn permission sweep) — see the deliberate note in the
 * report: factoring that pair out of `index.ts` would have merged badly with a
 * parallel change to that file, so the two call sites stay textually separate for
 * now and this one carries the comment.
 */
async function sendRemotePrompt(
  deps: RegisterRemoteControlDeps,
  threadId: string,
  text: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const snapshot = deps.store.snapshot()
  const thread = snapshot.threads.find((candidate) => candidate.id === threadId)
  if (!thread) return { ok: false, error: 'That Thread is no longer on this machine.' }
  const workspace = snapshot.workspaces.find((candidate) => candidate.id === thread.workspaceId)
  if (!workspace) return { ok: false, error: 'That Thread’s Workspace is gone.' }
  const agentId = deps.pool.agentIdForWorkspace(workspace.dir)
  const agent = agentId ? deps.pool.get(agentId) : null
  if (!agentId || !agent) {
    return {
      ok: false,
      error: 'That Workspace is not open on the desktop — open it there first, then send.',
    }
  }
  deps.pool.touch(agentId)
  deps.activity.beginTurn(agentId)
  deps.emitStatus(deps.threadStatus.beginTurn(agentId, threadId))
  try {
    const result = await runPromptTurn(
      deps.turn,
      { kind: 'renderer', sender: BROADCAST_SENDER },
      agent,
      {
        agentId,
        threadId,
        workspaceId: workspace.id,
        sessionId: thread.sessionId,
        text,
      },
    )
    if (result.ok) return { ok: true }
    if (result.kind === 'not-signed-in') {
      return { ok: false, error: 'Vibe is signed out on the desktop — sign in there first.' }
    }
    return { ok: false, error: result.error }
  } finally {
    deps.activity.endTurn(agentId)
    deps.emitStatus(deps.threadStatus.endTurn(agentId, threadId))
    deps.emitStatus(deps.threadStatus.clearThread(threadId))
  }
}

/**
 * Register the Remote control channels and start the service's state load.
 *
 * Returns the relay main pushes its two event flows into (status changes and teed
 * transcript entries) — the only coupling in the other direction.
 */
export function registerRemoteControlIpc(deps: RegisterRemoteControlDeps): RemoteControlRelay & {
  dispose(): void
} {
  const service = new RemoteControlService(deps)
  void service.restore()

  ipcMain.handle(IPC.remoteControlStatus, (): Promise<RemoteControlStatus> => service.status())

  ipcMain.handle(
    IPC.remoteControlSetEnabled,
    (_event, enabled: boolean): Promise<RemoteControlStatus> => service.setEnabled(enabled === true),
  )

  return {
    pushThreadStatus: (change) => service.pushThreadStatus(change),
    pushEntry: (threadId, entry) => service.pushEntry(threadId, entry),
    dispose: () => service.dispose(),
  }
}
