import {
  lazy,
  Suspense,
  useEffect,
  useReducer,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from 'react'
import type {
  AuthMethod,
  BotRecord,
  ListMetadataResult,
  StartThreadResult,
  ThreadAgentControls,
  ThreadConfigAxis,
  ThreadConnection,
  ThreadMeta,
  VibeDetectResult,
} from '../../shared/ipc'
import { routeThreadResult } from './connection/routing'
import {
  agentIdOf,
  connectedWorkspaceIds,
  connectionsReducer,
  initialConnections,
  selectedConnection,
  shouldConnect,
} from './connection/connections'
import {
  initialWorkspaceThreads,
  panesOf,
  workspaceThreadsReducer,
  workspaceThreadStateFor,
  selectedFor,
  type WorkspaceThreadState,
} from './connection/workspace-threads'
import { ConnectedWorkspace, type ConversationPane } from './connection/ConnectedWorkspace'
import {
  routeThreadSelection,
  seedSessionId,
  shouldDiscardDraftThread,
  type ThreadIdentity,
  type ThreadSelectionTarget,
  type ThreadView,
} from './connection/thread-selection'
import { planPrimaryThreadPromotion } from './connection/side-thread-promotion'
import { reconcileRestoredSideThreadPlacement } from './connection/side-thread-restoration'
import { useThreadControls } from './connection/use-thread-controls'
import { useWorkspaceActions } from './connection/use-workspace-actions'
import { resolveActiveControls } from './connection/resolve-controls'
import { snapshotSideDraftControls } from './connection/side-thread-controls'
import { setThreadStatus, type ThreadStatusMap } from './conversation/thread-status'
import { Conversation } from './conversation/Conversation'
import {
  isComposerDraftEmpty,
  promoteComposerDraftToPersistent,
  stageMessageSelectionContext,
} from './conversation/composer-draft-store'
import type { MessageSelection } from './conversation/message-selection'
import { replayCache, wireReplayCacheInvalidation } from './conversation/replay-cache'
import { setWorkspaceControls, workspaceControlsKey } from './connection/workspace-controls-store'
import {
  getWorkspaceModelPick,
  modelPickToSeed,
  setWorkspaceModelPick,
} from './connection/workspace-model-pick'
import { PanelRight, Terminal } from 'lucide-react'
import { IconButton } from './ui/icon-button'
import { OpenInEditorButton } from './editors/OpenInEditorButton'
import { Shell, type WorkspaceFlags } from './shell/Shell'
import { firstRunState } from './shell/first-run'
import { loadHosts, useSessionHosts } from './shell/new-session/session-hosts-store'
import { parseSshWorkspaceDir, sshWorkspaceDir } from '../../shared/ssh-workspace'
import {
  promoteWorkspaceFirstPrompt,
  stashThreadFirstPrompt,
  stashWorkspaceFirstPrompt,
  type FirstPromptImage,
  type FirstPromptPayload,
} from './shell/first-prompt-queue'
import { getWorkspaceCommands } from './conversation/workspace-commands'
import { installBannerMessage } from './shell/install-banner'
import { InstallBanner } from './shell/InstallBanner'
import { findSelectedThread, type NavState } from './shell/nav-reducer'
import { initialNavHistory, navHistoryReducer } from './shell/nav-history'
import {
  getSidebarCollapsed,
  setSidebarCollapsed as setSidebarCollapsedStore,
} from './shell/sidebar-collapsed-store'
import {
  SIDEBAR_COLLAPSE_QUERY,
  nextSidebarToggle,
  resolveSidebarLayout,
} from './shell/sidebar-responsive'
import { useSidebarPeek } from './shell/sidebar-peek'
import { useMediaQuery } from './lib/use-media-query'
import {
  closeWorkspaceSurface,
  getWorkspacePanel,
  openWorkspaceSideThreadSurface,
  promoteWorkspaceSideThreadSurface,
  toggleWorkspacePanelVisibility,
  toggleWorkspaceTerminalSurface,
  useWorkspacePanel,
  type SideThreadLifecycle,
} from './side-panel/side-panel-store'
import { deriveUnifiedThreads, workspaceFlags, type UnifiedThreadRow } from './shell/unified-threads'
import { botBeingRead, deriveBotRows, markBotMeta, type BotSidebarRow } from './bots/bot-rows'
import { getBotsSeen, markBotSeen } from './bots/bot-seen-store'
import { useBots } from './bots/use-bots'
import type { BotHeaderActions, BotIdentity } from './bots/BotHeader'
import type { BotFormTarget } from './bots/bot-form'
import { useRoutines } from './routines/use-routines'
import type { RoutineFormTarget } from './routines/routine-form'
import { useBotLifecycle } from './bots/use-bot-lifecycle'
import { conversationViewKey, initialConversationEpochs } from './bots/conversation-reset'
import { EmptyState } from './shell/EmptyState'
import { ColdOutlet, TransientOutlet } from './shell/Outlet'

/**
 * Code-split rendering (perf: first-open main-thread work). Every view below is a
 * ROUTED overlay — Settings, Skills, the Bot form, the Routine editor/section and the
 * ⌘K palette — so none of it is on the FIRST PAINT (Shell + the conversation outlet).
 * Imported statically they used to be evaluated in full on launch, in the same 5.5 MB
 * chunk as the conversation; as `lazy` entries rollup emits them as their own chunks
 * that are fetched when the view is actually opened. The named-export modules map to a
 * default export here, keeping the components' own signatures (props included) intact.
 */
const SettingsView = lazy(() =>
  import('./settings/SettingsView').then((m) => ({ default: m.SettingsView })),
)
const SkillsView = lazy(() =>
  import('./skills/SkillsView').then((m) => ({ default: m.SkillsView })),
)
const SearchPalette = lazy(() =>
  import('./search/SearchPalette').then((m) => ({ default: m.SearchPalette })),
)
const BotFormView = lazy(() =>
  import('./bots/BotFormView').then((m) => ({ default: m.BotFormView })),
)
const RoutineFormView = lazy(() =>
  import('./routines/RoutineFormView').then((m) => ({ default: m.RoutineFormView })),
)
const RoutinesSection = lazy(() =>
  import('./routines/RoutinesSection').then((m) => ({ default: m.RoutinesSection })),
)

/** A stable empty live-set for Workspaces with no live-state yet (no re-alloc). */
const NO_LIVE: ReadonlySet<string> = new Set()

/**
 * Thin glue (ADR-0006): App owns IPC/data wiring — detection, the persisted
 * Workspace/Thread metadata, NAVIGATION (the pure nav reducer), and the
 * PER-WORKSPACE connection registry — and renders the persistent `<Shell>`, which
 * is now a presentational two-pane layout fed a fully-computed outlet.
 *
 * The warm-agent pool (TB2 #47) keeps many Workspaces' agents alive at once, so
 * connection state is tracked PER Workspace (`connections`, keyed by `workspaceId`)
 * rather than TB1's single `connect`. Selecting a Workspace connect-or-REUSES its
 * warm agent and routes the outlet to THAT Workspace; every connected Workspace's
 * view stays MOUNTED (hidden when not selected) so its background turn keeps
 * streaming and switching back is instant with no re-handshake. The outlet is
 * routed off the NAV SELECTION (not a single global connect), so a cold click on a
 * never-connected Workspace replays correctly even after another connected
 * (TB1-review finding 2); the sidebar suppresses per-Thread highlights for a
 * connected Workspace, whose live view owns Thread selection (finding 1).
 *
 * The Workspace/Thread lifecycle mutations live in `useWorkspaceActions` and the
 * per-Thread agent-controls choreography in `useThreadControls` — App wires live
 * state into them; the auth/settings/empty-state UIs live in their feature slices.
 */
export function App(): JSX.Element {
  const [detect, setDetect] = useState<VibeDetectResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [opening, setOpening] = useState(false)
  // Whether the left sidebar is collapsed (#127): renderer-only UI chrome, seeded
  // from localStorage (default expanded) and persisted best-effort on toggle. It
  // never touches nav/selection/connections — the <aside> stays mounted, its width
  // just animates to 0 so the outlet reclaims the space.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    getSidebarCollapsed(window.localStorage),
  )
  // Responsive collapse: below 1160px the sidebar folds itself. This is an OVERRIDE
  // layered over the stored preference, never a write to it — see `sidebar-responsive.ts`.
  // Widening the window therefore restores whatever the user actually chose.
  const sidebarNarrow = useMediaQuery(SIDEBAR_COLLAPSE_QUERY)
  // Pinned-open-while-narrow: transient by design (a narrow window is not a preference),
  // so it resets whenever the window crosses the breakpoint.
  const [sidebarNarrowOpen, setSidebarNarrowOpen] = useState(false)
  useEffect(() => {
    setSidebarNarrowOpen(false)
  }, [sidebarNarrow])
  const sidebarLayoutBase = resolveSidebarLayout({
    stored: sidebarCollapsed,
    narrow: sidebarNarrow,
    peeking: false,
    narrowOpen: sidebarNarrowOpen,
  })
  // Hover-to-peek is only armed when there IS something to reveal.
  const sidebarPeek = useSidebarPeek(sidebarLayoutBase.collapsed)
  const sidebarLayout = resolveSidebarLayout({
    stored: sidebarCollapsed,
    narrow: sidebarNarrow,
    peeking: sidebarPeek.peeking,
    narrowOpen: sidebarNarrowOpen,
  })
  function toggleSidebar(): void {
    // A click is an explicit decision: drop any hover-peek so the two don't fight.
    sidebarPeek.cancelPeek()
    const next = nextSidebarToggle({
      stored: sidebarCollapsed,
      narrow: sidebarNarrow,
      narrowOpen: sidebarNarrowOpen,
    })
    if (next.stored !== sidebarCollapsed) {
      setSidebarCollapsed(next.stored)
      setSidebarCollapsedStore(window.localStorage, next.stored)
    }
    setSidebarNarrowOpen(next.narrowOpen)
  }
  // The Search palette (#174): renderer-only open flag; ⌘K toggles it from
  // anywhere (window-level, so it works with the composer focused).
  const [searchOpen, setSearchOpen] = useState(false)
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  // Navigation (decision 2): WHICH Workspace/Thread the user is looking at —
  // lifted here so the connect flow (Open project, Continue, sign-in) can drive it.
  // Wrapped in the pure history reducer so the header's back/forward arrows walk
  // real moves; NavAction dispatches pass through unchanged (nav-history.ts).
  const [navHistory, navDispatch] = useReducer(navHistoryReducer, initialNavHistory)
  const nav = navHistory.present
  // Per-Workspace connection registry (decision 3): one ConnectState per warm
  // Workspace, so switching between two is instant and both keep streaming.
  const [connections, connDispatch] = useReducer(connectionsReducer, initialConnections)
  // Per-Workspace, per-session Thread state (TB3 #48): the live set, bound sessions,
  // and the active (kept-mounted) Thread — lifted OUT of ConnectedWorkspace so the
  // sidebar + nav reducer are the single source of truth for selection/live-state.
  const [workspaceThreads, wtDispatch] = useReducer(workspaceThreadsReducer, initialWorkspaceThreads)
  // Per-Thread live status (TB3 #48, #53): streaming (turn in flight) +
  // needsAttention (pending permission), keyed by threadId. The SINGLE source is
  // now main's `thread:status` push (#53) — main owns the authoritative turn +
  // permission lifecycle, so this covers NON-active live Threads the renderer never
  // mounts, not just the active one. The fold returns the same ref when unchanged
  // so a redundant push can't loop.
  const [statuses, setStatuses] = useState<ThreadStatusMap>({})
  // Persisted Workspaces + Threads (ADR-0005), listed cold on launch from
  // metadata alone — no agent spawned, no transcript loaded.
  const [recents, setRecents] = useState<ListMetadataResult>([])
  /**
   * The session stage's host selection (docs/specs/session-stage.md, phase 2). Subscribed
   * HERE, next to the other store reads, because the FIRST prompt decides where the session
   * runs — the stage's chip writes the selection and this component is what acts on it, so
   * the two can never disagree about where a chat was headed.
   */
  const sessionHosts = useSessionHosts()
  // The Mistro Bot records (#446, ADR-0027). Their ORDER and timestamps come from
  // the Threads in `recents`, not from these records — a record moves on an edit,
  // a conversation moves on a turn, and the sidebar answers "who did I speak to
  // most recently" (PRD story 5).
  const { bots, refreshBots } = useBots()
  // The **Routine** records (#471, ADR-0028): the Bot form lists them and the
  // routine editor writes them. Read once and re-read on every write — nothing
  // about a record moves on its own (see `use-routines.ts` on the one thing that
  // does, and why it is not polled).
  const routines = useRoutines()
  // When each Bot was last OPENED — renderer-only UI state (localStorage), the one
  // input the unread dot needs that nothing else in the app tracks.
  const [botsSeen, setBotsSeen] = useState(() => getBotsSeen(window.localStorage))
  // How many times each Thread's live view has been reset by a "Start over" — the
  // key that remounts it, so it stops holding the retired session. See
  // `bots/conversation-reset.ts`.
  const [conversationEpochs, setConversationEpochs] = useState(initialConversationEpochs)
  // The last refused Bot action, shown on that Bot's header until dismissed (#447
  // review, D2): the confirm dialog closes on click, so this is the only place the
  // user can learn that nothing happened. Keyed by Thread so it cannot leak onto a
  // different Bot's header.
  const [botActionError, setBotActionError] = useState<{ threadId: string; message: string } | null>(
    null,
  )
  // Restoration reconciliation must happen exactly once. Re-running it for live
  // state changes can race a just-bound Side Thread's metadata refresh or erase an
  // in-memory Draft (which intentionally has no metadata yet).
  const restoredPanelsReconciledRef = useRef(false)
  // Workspaces with a connect IN FLIGHT, tracked synchronously so a fast double-
  // select can't fire two `startThread`s (the `connections` closure is stale
  // within a render frame, so a state check alone would let both through).
  const connectingRef = useRef<Set<string>>(new Set())
  // The committed selected Workspace, read synchronously by an async connect to
  // decide whether to pull focus to its just-opened Thread (don't yank focus if the
  // user has since switched away). Mirrors the latest rendered nav selection.
  const selectionRef = useRef<string | null>(nav.selectedWorkspaceId)
  selectionRef.current = nav.selectedWorkspaceId

  // The per-Thread agent-controls choreography (#66/#70/#72/#75, ADR-0007): the
  // optimistic-apply/revert/cache idiom + the stale-closure mirror ref live in the hook.
  // A CONFIRMED model pick is also lifted to the per-Workspace store, so it survives a
  // restart and seeds the next session (v2 residue; workspace-model-pick) — the same
  // lift the session stage's pre-thread pick goes through, which is why it is a named
  // function and not the hook's inline callback.
  const controls = useThreadControls(workspaceThreads, wtDispatch, liftWorkspaceModelPick)

  /**
   * The session stage's PENDING thread id: the id the stage's composer picks are
   * cached against (the draft-config seam needs a thread id before any thread
   * exists) and the id the first prompt mints the thread with, so the cached
   * picks ride into the minted session's bind apply. Regenerated after every
   * send, so the next stage visit starts with clean picks; never a row anywhere
   * until the prompt mints it.
   */
  const stageDraftIdRef = useRef<string>(crypto.randomUUID())

  /** Cache one of the stage composer's config picks against the pending thread. */
  function preselectStageDraftConfig(axis: ThreadConfigAxis, value: string): void {
    const target = nav.selectedWorkspaceId ?? recents[0]?.id ?? null
    if (!target) return
    controls.preselectDraftConfig(target, stageDraftIdRef.current, axis, value)
    // The model axis ALSO lifts to the Workspace's standing intent — the same
    // lift the old stage's model dropdown made, so an idle Workspace's connect
    // still seeds the pick (`seedPersistedModelPick`).
    if (axis === 'model') liftWorkspaceModelPick(target, value)
  }

  /**
   * Record a model pick as a Workspace's STANDING intent (localStorage, the same key
   * identity as the #153 controls cache). Shared by a confirmed in-thread pick and
   * the session stage's pre-thread pick: the first prompt carries the intent into
   * main's pending apply, so the minted session starts on the picked model.
   */
  function liftWorkspaceModelPick(workspaceId: string, modelId: string): void {
    const dir = recents.find((w) => w.id === workspaceId)?.dir
    if (dir) {
      setWorkspaceModelPick(window.localStorage, workspaceControlsKey(workspaceId, dir), modelId)
    }
  }

  async function runDetect(): Promise<void> {
    setLoading(true)
    const result = await window.api.detectVibe()
    setDetect(result)
    setLoading(false)
  }

  async function refreshRecents(): Promise<void> {
    const metadata = await window.api.listMetadata()
    if (!restoredPanelsReconciledRef.current) {
      reconcileRestoredSideThreadPlacement(metadata)
      restoredPanelsReconciledRef.current = true
    }
    setRecents(metadata)
  }

  /**
   * Identify the selected renderer-only Draft Thread that becomes abandoned by a
   * navigation. Composer state is read only inside the user event, so App does not
   * subscribe to every keystroke just to make this leave-time decision.
   */
  function findAbandonedSelectedDraft(
    targetThread: ThreadSelectionTarget,
  ): ThreadIdentity | null {
    const workspaceId = nav.selectedWorkspaceId
    const threadId = nav.selectedThreadId
    if (!workspaceId || !threadId) return null
    const wts = workspaceThreadStateFor(workspaceThreads, workspaceId)
    if (!wts || wts.active !== threadId) return null
    const conn = connections[workspaceId]
    const primaryThreadId = conn?.status === 'connected' ? conn.thread.threadId : null
    const durableThreadIds = new Set(threadsForWorkspace(recents, workspaceId).map((t) => t.id))
    return shouldDiscardDraftThread({
      selectedThread: { workspaceId, threadId },
      targetThread,
      primaryThreadId,
      liveThreadIds: wts.live,
      boundSessions: wts.bound,
      durableThreadIds,
      composerIsEmpty: isComposerDraftEmpty(threadId),
      threadIsStreaming: statuses[threadId]?.streaming === true,
    })
      ? { workspaceId, threadId }
      : null
  }

  /** Replace an abandoned Draft Thread in navigation and discard its renderer state. */
  function replaceAbandonedDraft(
    targetThread: ThreadSelectionTarget,
    targetNav: NavState,
  ): boolean {
    const discarded = findAbandonedSelectedDraft(targetThread)
    if (!discarded) return false
    navDispatch({ type: 'replace-selection', target: targetNav, discarded })
    actions.discardDraftThread(discarded.workspaceId, discarded.threadId)
    return true
  }

  /** Navigate to a Thread, replacing an empty outgoing Draft instead of remembering it. */
  function selectThreadInNavigation(targetThread: ThreadIdentity): void {
    const targetNav: NavState = {
      selectedWorkspaceId: targetThread.workspaceId,
      selectedThreadId: targetThread.threadId,
      view: 'conversation',
    }
    if (replaceAbandonedDraft(targetThread, targetNav)) return
    navDispatch({
      type: 'select-thread',
      workspaceId: targetThread.workspaceId,
      threadId: targetThread.threadId,
    })
  }

  /** Navigate to a Workspace with no live Thread yet, discarding an empty outgoing Draft. */
  function selectWorkspaceInNavigation(workspaceId: string): void {
    if (nav.selectedWorkspaceId === workspaceId) {
      navDispatch({ type: 'select-workspace', workspaceId })
      return
    }
    const targetNav: NavState = {
      selectedWorkspaceId: workspaceId,
      selectedThreadId: null,
      view: 'conversation',
    }
    if (replaceAbandonedDraft({ workspaceId, threadId: null }, targetNav)) return
    navDispatch({ type: 'select-workspace', workspaceId })
  }

  /**
   * Select a Thread from the sidebar (TB3 #48): pin it in nav (the single source of
   * truth) and open it READY TO RESUME — no Continue step (#resume-on-first-prompt):
   *
   * - Connected Workspace: host the Thread live immediately (`open`). Conversation
   *   hydrates its JSONL history for instant reading, the composer is ENABLED, and
   *   its FIRST prompt resumes the stored session via main's `ensureBoundSession`
   *   (`session/load`, re-binding fresh + "context reset" notice on failure) — the
   *   exact lazy binding a draft uses, so reading stays free until you actually send.
   * - No connection yet (cold app start / evicted agent): auto-continue — spawn-or-
   *   reuse the Workspace agent seeded with THIS Thread (`continueColdThread`), the
   *   same call the old Continue button made, just without the button.
   * - Connecting / sign-in / error: nav-select only; the transient outlet resolves.
   */
  function selectThreadInWorkspace(workspaceId: string, threadId: string): void {
    const currentPanel = getWorkspacePanel(workspaceId)
    const promotion = planPrimaryThreadPromotion(
      currentPanel,
      threadId,
      workspaceThreadStateFor(workspaceThreads, workspaceId)?.live ?? NO_LIVE,
    )
    // Remove the alternate presentation FIRST. An external-store update may render
    // synchronously, so this order guarantees there is never a frame with the same
    // Thread mounted centrally and in the Side panel. Ordinary rows are a same-ref
    // no-op and do not notify the panel store.
    if (promotion.panel !== currentPanel) {
      closeWorkspaceSurface(workspaceId, `thread:${threadId}`)
    }
    selectThreadInNavigation({ workspaceId, threadId })
    hostSelectedThread(workspaceId, threadId, promotion.view)
  }

  /**
   * The NON-nav half of a Thread selection: host it live / auto-continue it. Split
   * from `selectThreadInWorkspace` so a history jump (back/forward) can replay the
   * same side effects — nav alone moves the sidebar highlight, but the mounted
   * conversation follows `workspaceThreads`' active pointer, which lives here.
   */
  function hostSelectedThread(
    workspaceId: string,
    threadId: string,
    currentView?: ThreadView,
  ): void {
    const status = connections[workspaceId]?.status
    if (status === 'connected') {
      // An already-hosted Thread only changes the primary pointer: its bound session,
      // turn, queue, permissions, and transcript remain untouched. A cold Thread takes
      // the existing `open` path, which makes it live for process-free replay + lazy
      // session resume on its next prompt.
      wtDispatch({
        type: currentView === 'live' ? 'select' : 'open',
        workspaceId,
        threadId,
      })
      return
    }
    if (workspaceThreadStateFor(workspaceThreads, workspaceId)) {
      wtDispatch({ type: 'select', workspaceId, threadId })
    }
    if (status === undefined) {
      const meta = threadsForWorkspace(recents, workspaceId).find((t) => t.id === threadId)
      if (meta) void continueColdThread(meta)
    }
  }

  /**
   * Point navigation at a Thread WITHOUT the abandon-draft reconciliation a sidebar
   * click runs. Two moves need exactly this (V6): focusing the column the user just
   * clicked into, and putting a new session in the second column. In both, the Thread
   * being left behind is still ON SCREEN in the other column — discarding its empty
   * draft would delete a conversation the user can see.
   */
  function pointNavigationAt(workspaceId: string, threadId: string): void {
    navDispatch({ type: 'select-thread', workspaceId, threadId })
  }

  /**
   * Focus a COLUMN (V6). Prompts, approvals and the tab strip's current tab all
   * follow this pointer, so clicking into the right-hand conversation is what makes
   * the next prompt that column's — never the one you were last in.
   */
  function focusPane(workspaceId: string, threadId: string): void {
    const wts = workspaceThreadStateFor(workspaceThreads, workspaceId)
    if (!wts) return
    // Already there: no dispatch at all (and no re-render of either column).
    if (wts.active === threadId && nav.selectedThreadId === threadId) return
    if (wts.panes.includes(threadId)) {
      pointNavigationAt(workspaceId, threadId)
      wtDispatch({ type: 'select', workspaceId, threadId })
      return
    }
    // A cold replayed pane has no live entry: hosting it is the ordinary select path.
    selectThreadInNavigation({ workspaceId, threadId })
  }

  /**
   * A click on a TAB in the chrome bar (V7). A tab whose Thread already owns a column
   * only moves focus there — exactly what `focusPane` does — because a tab click must
   * never delete the empty draft sitting in the other column (the sidebar's own
   * `selectThreadInWorkspace` reconciles drafts, and that is right for the sidebar but
   * wrong for a tab pointing at a conversation already on screen). A tab-only Thread
   * still takes the full path: it has to load into the focused column.
   */
  function selectTabThread(workspaceId: string, threadId: string): void {
    const wts = workspaceThreadStateFor(workspaceThreads, workspaceId)
    if (wts?.panes.includes(threadId)) {
      focusPane(workspaceId, threadId)
      return
    }
    selectThreadInWorkspace(workspaceId, threadId)
  }

  /**
   * The tab strip's SPLIT-view gesture (V7): show a tab's Thread in the OTHER column.
   *
   * A Thread already on screen is left alone — both columns are visible, so there is
   * nothing to open and a column may never hold the same Thread twice. A tab-only
   * LIVE Thread goes through `open-in-other-pane`, which keeps the FOCUSED column
   * where it is (unlike the split button, which always rebuilds around the left one)
   * and focuses what it just placed; nav follows it, exactly as it does after the
   * split button. A Thread that is still COLD has no column to go to — hosting it is
   * what makes it a column — so it takes the ordinary tab path and lands in the
   * focused column, ready to resume.
   */
  function openThreadInOtherPane(workspaceId: string, threadId: string): void {
    const wts = workspaceThreadStateFor(workspaceThreads, workspaceId)
    if (wts?.panes.includes(threadId)) return
    if (!wts || !wts.live.has(threadId)) {
      selectTabThread(workspaceId, threadId)
      return
    }
    wtDispatch({ type: 'open-in-other-pane', workspaceId, threadId })
    pointNavigationAt(workspaceId, threadId)
  }

  /**
   * Split / merge the conversation columns (V6). Splitting opens a SECOND session
   * beside the first: the most recent other open Thread when the Workspace has one,
   * else a fresh draft — so the button always yields two columns to work in. Merging
   * collapses onto the FOCUSED column, keeping whatever is open as a tab.
   */
  function toggleSplitPane(): void {
    const workspaceId = nav.selectedWorkspaceId
    if (!workspaceId) return
    const wts = workspaceThreadStateFor(workspaceThreads, workspaceId)
    if (!wts) return
    if (wts.panes.length > 1) {
      wtDispatch({ type: 'unsplit', workspaceId })
      return
    }
    const other =
      rows.find((row) => row.live && row.thread.id !== wts.active)?.thread.id ??
      crypto.randomUUID()
    wtDispatch({ type: 'split', workspaceId, threadId: other })
    pointNavigationAt(workspaceId, other)
  }

  /**
   * Header back/forward (#future no more): move the nav-history pointer, then
   * replay the target's Thread through the same hosting side effects a sidebar
   * click runs — otherwise the highlight would move while the mounted view stayed.
   * Settings/skills/workspace-only targets need no side effects (outlet reads nav).
   */
  function goNavHistory(direction: 'history-back' | 'history-forward'): void {
    const target =
      direction === 'history-back' ? navHistory.past.at(-1) : navHistory.future[0]
    if (!target) return
    if (target.view === 'conversation' && target.selectedWorkspaceId && target.selectedThreadId) {
      const targetThread = {
        workspaceId: target.selectedWorkspaceId,
        threadId: target.selectedThreadId,
      }
      if (!replaceAbandonedDraft(targetThread, target)) navDispatch({ type: direction })
      hostSelectedThread(target.selectedWorkspaceId, target.selectedThreadId)
      return
    }
    navDispatch({ type: direction })
  }

  // The Workspace/Thread lifecycle mutations (delete / remove-project / flags /
  // rename): multi-store reconciliation behind one seam (use-workspace-actions.ts).
  const actions = useWorkspaceActions({
    recents,
    nav,
    connections,
    workspaceThreads,
    navDispatch,
    connDispatch,
    wtDispatch,
    setStatuses,
    refreshRecents,
    selectThreadInWorkspace,
    storage: window.localStorage,
  })

  /**
   * Restart persistence of the model pick (v2's closing residue; workspace-model-pick):
   * the per-Thread `selected` cache (#72) is renderer memory, so after a restart every
   * minted or resumed Thread answers on the agent's configured default again. The
   * per-Workspace pick is seeded as INTENT — the same `cache-selection` a draft pre-pick
   * (#75) writes — so the EXISTING validated paths apply it: a first prompt carries it in
   * `controlIntent` for main's pending apply (before the turn runs), and a resume's bind
   * re-asserts it through `reassertions`, which also drops a pick the session no longer
   * advertises. No second apply path, and a stale pick self-heals.
   */

  /** The Workspace's persisted pick, under the same key identity as the #153 controls cache. */
  function persistedModelPickFor(workspaceId: string): string | null {
    const dir = recents.find((w) => w.id === workspaceId)?.dir
    return dir
      ? getWorkspaceModelPick(window.localStorage, workspaceControlsKey(workspaceId, dir))
      : null
  }

  /**
   * Seed a minted/connected Thread with the Workspace's pick when the Thread has no model
   * intent of its own. SAFE only outside a tick that already dispatched a
   * `cache-selection` for this Thread (the `selected` read is this render's state): the
   * call sites with a same-tick pre-pick guard on the pre-pick's own value instead.
   */
  function seedPersistedModelPick(workspaceId: string, threadId: string): void {
    const value = modelPickToSeed(
      selectedFor(workspaceThreads, workspaceId, threadId),
      persistedModelPickFor(workspaceId),
    )
    if (value) wtDispatch({ type: 'cache-selection', workspaceId, threadId, axis: 'model', value })
  }

  /**
   * Record a Workspace connect outcome: set its ConnectState and, when connected,
   * (re)seed its per-session live-state with the agent's auto-opened Thread. Pull
   * focus to that Thread when the user is still on this Workspace (`focus`, or the
   * live selection still matches) — so the sidebar highlights the live Thread and
   * the outlet routes to it, without yanking focus from a Workspace switched-to
   * while this connect was in flight.
   */
  function applyConnectResult(workspaceId: string, result: StartThreadResult, focus: boolean): void {
    const state = routeThreadResult(result)
    // A restored Side descriptor can name the Thread selected by start/open. Resolve
    // that primary-presentation conflict before the connection state makes it central.
    if (state.status === 'connected') {
      closeWorkspaceSurface(workspaceId, `thread:${state.thread.threadId}`)
    }
    connDispatch({ type: 'set', workspaceId, state })
    if (state.status !== 'connected') return
    // The hero's "chat right away" on an idle Workspace rides on the WORKSPACE
    // until this moment; the connect names the Thread it landed on, so the
    // stash moves onto that id — the Conversation takes and sends it on mount.
    // A no-op for every ordinary connect (nothing stashed).
    promoteWorkspaceFirstPrompt(workspaceId, state.thread.threadId)
    // Seed the connect-time (primary) Thread's controls per-Thread (#70) from the
    // connection's `session/new` values — every sibling Thread later seeds its own on
    // `bind`. A non-default selection lost to a session reset (re-warm / cold continue)
    // is now re-asserted after the resume's `bind` via `reassertAfterResume` (#72), from
    // the per-Thread `selected` cache that survives this `connect`-reset.
    wtDispatch({
      type: 'connect',
      workspaceId,
      threadId: state.thread.threadId,
      sessionId: state.thread.sessionId,
      controls: {
        modes: state.thread.modes,
        models: state.thread.models,
        reasoningEffort: state.thread.reasoningEffort,
      },
    })
    // The connect-time Thread inherits the Workspace's persisted pick (a re-warm keeps its
    // own — `connect` preserves `selected`, and the seed defers to an existing intent).
    seedPersistedModelPick(workspaceId, state.thread.threadId)
    if (focus || selectionRef.current === workspaceId) {
      selectThreadInNavigation({ workspaceId, threadId: state.thread.threadId })
    }
  }

  /**
   * New-thread (#58): a renderer-only live draft, matching t3code. Mint a durable
   * Thread id locally (Chromium `crypto.randomUUID()`), host it LIVE on the selected
   * Workspace's agent + select it — but persist NOTHING. No `createDraft` IPC, no
   * metadata record, no JSONL, and nothing to `refreshRecents`. The draft becomes
   * durable only on its FIRST prompt, when `sendPrompt` carries THIS id to main's
   * `ensureBoundSession` → `mintAndBind`, which mints `session/new` and persists the
   * record under this preserved id. So an abandoned draft leaves zero residue and
   * vanishes on restart; the sidebar only ever lists prompted Threads.
   */
  function newThread(workspaceId: string, presetId?: string): string {
    const threadId = presetId ?? crypto.randomUUID()
    wtDispatch({ type: 'open', workspaceId, threadId })
    // A fresh draft inherits the Workspace's pick as standing intent: the chip shows it,
    // and the first prompt carries it to main, which applies it to the minted session
    // BEFORE the turn runs — so a pick survives the restart the pick was made in.
    seedPersistedModelPick(workspaceId, threadId)
    selectThreadInNavigation({ workspaceId, threadId })
    return threadId
  }

  /**
   * Start a new thread in a SPECIFIC project from its sidebar ＋ (#138/#131): the
   * deliberate "start working here" trigger (folding a project is peek-only and never
   * connects). If the project is ALREADY connected, mint a draft on its warm agent
   * (`newThread`); otherwise `selectWorkspace` it — which pins it in nav and
   * spawns/reuses its agent, landing on a live thread to work in. Reuses the existing
   * functions; keeps `selectWorkspace` reachable now that the header fold no longer
   * calls it.
   */
  function newThreadInWorkspace(workspaceId: string): void {
    if (connections[workspaceId]?.status === 'connected') newThread(workspaceId)
    else selectWorkspace(workspaceId)
  }

  /**
   * The sidebar's primary "New chat" — the session stage (docs/specs/session-stage.md).
   * It ROUTES to the new-session screen rather than minting a draft Thread: the
   * target Workspace stays pinned (the screen composes its greeting + composer
   * against it), its agent is warmed on entry, and a Thread only comes into
   * existence when the first prompt is sent — so clicking New chat any number of
   * times leaves zero thread rows behind (the old flow minted a draft per click).
   * With NO projects yet it still opens the project picker.
   */
  function startNewChat(): void {
    const target = nav.selectedWorkspaceId ?? recents[0]?.id ?? null
    if (!target) {
      // No local project yet: with an SSH host configured the stage is still worth opening
      // (its host chip can start a remote session), otherwise Open-project is the only move.
      if (sessionHosts.hosts.length === 0) {
        void openProject()
        return
      }
      navDispatch({ type: 'open-new-session' })
      return
    }
    if (nav.selectedWorkspaceId !== target) selectWorkspaceInNavigation(target)
    navDispatch({ type: 'open-new-session' })
    ensureWorkspaceConnected(target)
  }

  /**
   * Pick the target project from the session stage's project chip: pin it WITHOUT
   * the restoring select (the screen stays up — the restoring one would reopen the
   * Workspace's remembered active Thread and leave the screen), warm its agent,
   * and route a not-signed-in Workspace through the FULL select instead, because
   * its sign-in panel lives in the conversation view's TransientOutlet.
   */
  function pickProjectFromSessionStage(workspaceId: string): void {
    if (connections[workspaceId]?.status === 'not-signed-in') {
      selectWorkspace(workspaceId)
      return
    }
    if (nav.selectedWorkspaceId !== workspaceId) selectWorkspaceInNavigation(workspaceId)
    navDispatch({ type: 'open-new-session' })
    ensureWorkspaceConnected(workspaceId)
  }

  /**
   * The session stage's "chat right away" submit (the stage composer): start the
   * machinery and hand the payload to the first-prompt seam
   * (shell/first-prompt-queue), which the mounted Conversation drains on mount.
   * Same target rule as `startNewChat`; the two routes differ by connection
   * state — a warm Workspace mints a draft Thread NOW (the payload rides on its
   * id, and the composer's cached config picks ride with it), an idle one gets
   * `selectWorkspace`'d and the payload rides on the WORKSPACE until its
   * connect lands, when `applyConnectResult` promotes it onto the agent's
   * auto-opened Thread. Returns FALSE when there is no target to start in — the
   * stage composer keeps its payload for retry.
   */
  function startChatFromEmptyState(text: string, images: FirstPromptImage[]): boolean {
    // Where the session runs is part of the request (phase 2): an SSH host says "on that
    // machine, in the remote dir I typed", and NOTHING local is touched — a remote dir is
    // not a Workspace id, so the local branch below would silently start the wrong agent.
    if (sessionHosts.selection.kind === 'ssh') {
      void startRemoteChat(sessionHosts.selection.hostId, sessionHosts.remoteDir, { text, images })
      return true
    }
    const target = nav.selectedWorkspaceId ?? recents[0]?.id ?? null
    if (!target) return false
    if (connections[target]?.status === 'connected') {
      // Mint with the stage's PENDING id, so the config picks its composer cached
      // against it follow the thread into its bind apply; then re-arm the stage
      // with a fresh pending id for the next visit.
      const threadId = newThread(target, stageDraftIdRef.current)
      stageDraftIdRef.current = crypto.randomUUID()
      stashThreadFirstPrompt(threadId, { text, images })
    } else {
      stashWorkspaceFirstPrompt(target, { text, images })
      selectWorkspace(target)
    }
    return true
  }

  /**
   * Start a session on an SSH host (docs/specs/session-stage.md, phase 2): the remote twin of
   * `openProject`, because both open a Workspace that is not in `recents` yet.
   *
   * The shape is deliberately the same three steps openProject takes — ask main (which
   * persists the Workspace BEFORE handshaking, so even a failed connect leaves a recents row
   * to name the error against), re-read the list to learn the minted id, then key the
   * connection by it. The renderer composes the same `ssh://<hostId>/<remoteDir>` key main
   * persisted (shared/ssh-workspace) rather than guessing at a server-assigned name.
   *
   * The first prompt rides the WORKSPACE until the connect lands — the idle-local path's
   * stash — so `applyConnectResult` promotes it onto the Thread it lands on and the mounted
   * Conversation sends it. Nothing here waits for the remote agent: the phone's cold start
   * is exactly what the stage's "Starting agent…" row is for.
   */
  async function startRemoteChat(
    hostId: string,
    remoteDir: string,
    payload: FirstPromptPayload,
  ): Promise<void> {
    const result = await window.api.startThread({
      workspaceDir: remoteDir,
      sessionHost: { kind: 'ssh', hostId },
    })
    const list = await window.api.listMetadata()
    setRecents(list)
    const key = sshWorkspaceDir(hostId, remoteDir.trim())
    const workspace = key ? list.find((w) => w.dir === key) : undefined
    if (!workspace) {
      // Degraded (a failed persist / list): dispose the just-spawned agent rather than leak a
      // warm remote child the renderer can never reach.
      const agentId = agentIdOfResult(result)
      if (agentId) void window.api.stopAgent(agentId)
      return
    }
    stashWorkspaceFirstPrompt(workspace.id, payload)
    selectWorkspaceInNavigation(workspace.id)
    applyConnectResult(workspace.id, result, true)
  }

  // The Mistro Bot lifecycle (#447): create / save / delete / Start over, behind
  // the same kind of seam as `useWorkspaceActions` — each one reconciles several
  // stores in a specific order, and Start over's order is load-bearing enough to
  // be worth a test (`bots/use-bot-lifecycle.test.ts`).
  const botLifecycle = useBotLifecycle({
    connections,
    navDispatch,
    wtDispatch,
    setConversationEpochs,
    refreshBots,
    refreshRecents,
    selectThreadInWorkspace,
    continueColdThread,
    setActionError: setBotActionError,
  })

  useEffect(() => {
    void runDetect()
    void refreshRecents()
    // The host list is read once per app session (the store memoizes it), so the chip has
    // its options before the user opens it.
    void loadHosts()
  }, [])

  // Pool eviction (TB5 #50): when main evicts a warm agent (idle timeout or the
  // warm-count cap), drop the Workspaces holding those now-dead agentIds so the
  // next select re-warms lazily (a normal re-connect; history from the store, no
  // user-visible error). By contract the evicted agent is never the selected or
  // mid-turn one, so nothing the user is looking at vanishes. This also caps the
  // `acp:event` listener fan-out (bounded by MAX_WARM_AGENTS) — the prerequisite
  // #53 was waiting on; #53 itself (mounting all live siblings) is NOT done here.
  useEffect(() => {
    return window.api.onAgentEvicted((e) => {
      connDispatch({ type: 'evict', agentIds: new Set(e.agentIds) })
    })
  }, [])

  // Native application-menu actions (app-menu.ts): main owns the menu bar but the
  // renderer owns navigation, so "Settings…" (Cmd+,) arrives here and routes
  // through the same nav reducer as the in-app settings button.
  useEffect(() => {
    return window.api.onMenuAction((e) => {
      if (e.action === 'open-settings') navDispatch({ type: 'open-settings' })
    })
  }, [])

  // Per-Thread status push (#53): main is the single source of truth for the
  // sidebar's streaming / needs-attention indicators — it tracks each Thread's
  // turn + permission lifecycle and pushes a change whenever a flag flips, for ALL
  // live Threads (active or not, since main doesn't depend on a mounted view).
  // Fold each update into the registry; the same-ref guard means a redundant push
  // can't trigger a render, so there's no status->render->report loop.
  //
  // Subscribe FIRST, then pull the current statuses once (a renderer that mounts /
  // dev-reloads mid-turn would otherwise miss an in-flight turn until the next
  // flip). The pull only ADDS a Thread the live channel hasn't already spoken for
  // (`threadId in prev`), so a stale snapshot can't revert a turn-end the push
  // already delivered during the round trip.
  useEffect(() => {
    const off = window.api.onThreadStatus((e) => {
      setStatuses((prev) =>
        setThreadStatus(prev, e.threadId, { streaming: e.streaming, needsAttention: e.needsAttention }),
      )
    })
    void window.api.getThreadStatuses().then((list) => {
      setStatuses((prev) =>
        list.reduce(
          (map, e) =>
            e.threadId in map
              ? map
              : setThreadStatus(map, e.threadId, { streaming: e.streaming, needsAttention: e.needsAttention }),
          prev,
        ),
      )
    })
    return off
  }, [])

  // A Thread's title is auto-generated by vibe-acp from its FIRST prompt and pushed
  // after the fact (never in `session/new`), so a fresh draft is genuinely untitled
  // until then. Main persists the pushed title; re-pull the cold list so the sidebar
  // shows it (the ACTIVE Thread's header already updates live via the reducer). Titles
  // are low-frequency (once per Thread), so a re-pull per push is cheap and correct —
  // and it also lands a just-bound draft that wasn't yet in `recents`.
  useEffect(() => {
    return window.api.onThreadTitle(() => {
      void refreshRecents()
    })
  }, [])

  // Keep the SELECTED Bot's "seen" stamp current (#446) — the input the sidebar's
  // unread dot is derived from. The stamp is taken when a Bot becomes the selected
  // Thread, again whenever its live status flips (a turn opening or settling while
  // it is on screen), and once more as it stops being selected.
  //
  // Stamping ONLY at open is the bug this shape exists to avoid: your own prompt
  // and the agent's reply both advance the Thread's `lastActiveAt` after the open,
  // so on the next launch every Bot you had actually used would carry a dot that
  // means "unread" about a conversation you read to the end. Re-stamping while it
  // is watched is what makes the dot mean something.
  //
  // Keyed off the SELECTION, not off a click handler, so the sidebar row, a ⌘K hit
  // and a back/forward jump all count as reading it. `markBotSeen` is monotonic, so
  // a redundant stamp is harmless; the deps are primitives, so this cannot loop.
  const readBotThreadId = botBeingRead(nav.selectedThreadId, bots)
  const readBotStatus = readBotThreadId ? statuses[readBotThreadId] : undefined
  useEffect(() => {
    if (!readBotThreadId) return
    const stamp = (): void =>
      setBotsSeen(markBotSeen(window.localStorage, readBotThreadId, Date.now()))
    stamp()
    return stamp
  }, [readBotThreadId, readBotStatus?.streaming, readBotStatus?.needsAttention])

  // Wire the replay-cache invalidation ONCE: any acp:event session-tagged to a
  // cached (unmounted) Thread means main teed to its transcript behind our back,
  // and a thread:title push covers the cold store-only rename — both dirty the
  // entry so the next mount replays fresh instead of hydrating stale.
  useEffect(() => wireReplayCacheInvalidation(replayCache, window.api), [])

  /**
   * Select a Workspace from the sidebar: pin it in the nav reducer and
   * connect-OR-REUSE its warm agent. A never-connected (or errored) Workspace
   * lazily spawns its agent; a warm one (connecting / not-signed-in / connected) is
   * reused as-is — instant, no second spawn or handshake.
   */
  function selectWorkspace(workspaceId: string): void {
    // Restore this Workspace's remembered active Thread (TB3 #48) so the sidebar
    // highlights it and the kept-mounted outlet shows it again; a never-connected
    // Workspace just pins the Workspace (its cold list drives the cold outlet).
    const wts = workspaceThreadStateFor(workspaceThreads, workspaceId)
    if (wts) selectThreadInNavigation({ workspaceId, threadId: wts.active })
    else selectWorkspaceInNavigation(workspaceId)
    // Ignore a select while this Workspace's connect is already in flight (a fast
    // double-click) — the ref read is synchronous, so both clicks see it.
    if (connectingRef.current.has(workspaceId)) return
    if (shouldConnect(connections[workspaceId])) void connectWorkspace(workspaceId)
  }

  /** Spawn-or-reuse a Workspace's agent and record its connection (keyed by id). */
  async function connectWorkspace(workspaceId: string): Promise<void> {
    const workspace = recents.find((w) => w.id === workspaceId)
    if (!workspace) return
    connectingRef.current.add(workspaceId)
    connDispatch({ type: 'set', workspaceId, state: { status: 'connecting', workspaceDir: workspace.dir } })
    try {
      // A Workspace persisted with a synthetic `ssh://<hostId>/<remoteDir>` dir IS a remote
      // Workspace: its `dir` is the key main composes, and the host half names where to run.
      // Local dirs parse to null and the request keeps its original one-field shape.
      const ssh = parseSshWorkspaceDir(workspace.dir)
      const result = await window.api.startThread({
        workspaceDir: workspace.dir,
        ...(ssh ? { sessionHost: { kind: 'ssh' as const, hostId: ssh.hostId } } : {}),
      })
      applyConnectResult(workspaceId, result, false)
      void refreshRecents()
    } finally {
      connectingRef.current.delete(workspaceId)
    }
  }

  /**
   * Warm a Workspace's agent if it isn't already warm (ACP preload,
   * docs/specs/session-stage.md): the single gate behind the New chat route and the
   * launch-time prewarm. `shouldConnect` keeps a warm/connected/sign-in-needed
   * Workspace untouched, and the synchronous `connectingRef` read collapses a fast
   * double-fire (the same guard `selectWorkspace` uses).
   */
  function ensureWorkspaceConnected(workspaceId: string): void {
    if (connectingRef.current.has(workspaceId)) return
    if (!shouldConnect(connections[workspaceId])) return
    void connectWorkspace(workspaceId)
  }

  // ACP PRELOAD: at launch (and whenever the default target first becomes known),
  // spawn + handshake the selected-or-most-recent Workspace's agent so the first
  // prompt never waits on it — the user should never see "Starting agent…" for
  // longer than it takes to type. Once per Workspace per app session: a Workspace
  // the pool later evicts re-warms through the ordinary select path.
  const prewarmedRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    const target = nav.selectedWorkspaceId ?? recents[0]?.id ?? null
    if (!target || prewarmedRef.current.has(target)) return
    prewarmedRef.current.add(target)
    ensureWorkspaceConnected(target)
  }, [recents, nav.selectedWorkspaceId])

  /**
   * Restart recovery for a stale warm agent: Vibe caches keyring reads
   * PER-PROCESS (acp-capture §8), so a warm agent that started signed-out never
   * sees an out-of-band sign-in (terminal, another process) — its `_auth/status`
   * answers from the stale cache forever. Dispose the child, then re-run the
   * normal connect flow: the FRESH process re-reads the keychain, landing
   * connected if signed in or back at the sign-in panel if genuinely not.
   * `stopAgent` is awaited so `startThread` can't reuse the stale agent.
   */
  async function restartAgent(workspaceId: string, agentId: string): Promise<void> {
    await window.api.stopAgent(agentId)
    await connectWorkspace(workspaceId)
  }

  async function openProject(): Promise<void> {
    const workspaceDir = await window.api.openWorkspaceDialog()
    if (!workspaceDir) return
    // Already warm + connected? REUSE it — just select it. Re-opening would mint a
    // junk empty Thread on the (unchanged-agentId) ConnectedWorkspace, which won't
    // remount to show it.
    const warm = recents.find((w) => w.dir === workspaceDir)
    if (warm && connections[warm.id]?.status === 'connected') {
      selectWorkspace(warm.id)
      return
    }
    setOpening(true)
    try {
      const result = await window.api.startThread({ workspaceDir })
      // Main has now persisted the Workspace (even on not-signed-in / error, since
      // it records the open BEFORE the handshake), so re-fetch to learn its minted
      // id, then key the connection by it and select it.
      const list = await window.api.listMetadata()
      setRecents(list)
      const ws = list.find((w) => w.dir === workspaceDir)
      if (!ws) {
        // Degraded (a failed persist / list): we can't key or select this
        // connection, so dispose the just-spawned agent rather than leak a warm
        // connected child the renderer can never reach until quit.
        const agentId = agentIdOfResult(result)
        if (agentId) void window.api.stopAgent(agentId)
        return
      }
      selectWorkspaceInNavigation(ws.id)
      applyConnectResult(ws.id, result, true)
    } finally {
      setOpening(false)
    }
  }

  // After sign-in (or in-place re-auth) the Workspace's warm agent is already
  // started + signed in; open a Thread on it and land in a connected conversation.
  async function continueToThread(workspaceId: string, agentId: string): Promise<void> {
    applyConnectResult(workspaceId, await window.api.openThread({ agentId }), true)
    void refreshRecents()
  }

  /**
   * Continue a reopened Thread from the sidebar's cold list (TB4 #33). Spawn-or-
   * reuse its Workspace agent via `startThread`, passing `continueThreadId` so main
   * opens NO extra Thread and instead seeds the connection with THIS Thread (its
   * first prompt drives the `session/load` resume). Select the Workspace so the
   * outlet routes to its now-connected view.
   */
  async function continueColdThread(thread: ThreadMeta): Promise<void> {
    const workspace = recents.find((w) => w.id === thread.workspaceId)
    if (!workspace) return
    selectWorkspaceInNavigation(workspace.id)
    connDispatch({ type: 'set', workspaceId: workspace.id, state: { status: 'connecting', workspaceDir: workspace.dir } })
    const result = await window.api.startThread({ workspaceDir: workspace.dir, continueThreadId: thread.id })
    // Main opened NO extra Thread — the continued Thread IS the connection Thread, so
    // `applyConnectResult` seeds it live + selects it (its first prompt drives resume).
    applyConnectResult(workspace.id, result, true)
    void refreshRecents()
  }

  /** Sign-out / mid-session expiry: drop a Workspace back to its sign-in panel
   *  (same warm agent — never respawned). */
  function toSignInPanel(workspaceId: string, agentId: string, workspaceDir: string, authMethods: AuthMethod[]): void {
    connDispatch({ type: 'set', workspaceId, state: { status: 'not-signed-in', agentId, workspaceDir, authMethods } })
  }

  const connectedIds = connectedWorkspaceIds(connections)
  const selectedWs = nav.selectedWorkspaceId
  const selected = selectedConnection(connections, selectedWs)
  // The selected Workspace's side-panel state (#193): the window-header PanelRight icon
  // reflects + toggles the ACTIVE Workspace's panel directly through the shared
  // side-panel-store (per-Workspace, replacing the old app-global open flag). An empty-
  // string key when nothing's selected resolves to the frozen closed state; the header's
  // workspace-scoped controls DISABLE in that case rather than silently no-op.
  const activePanel = useWorkspacePanel(selectedWs ?? '')
  // Whether the panel is showing a terminal RIGHT NOW — the header Terminal toggle's
  // pressed state (the side-panel toggle's pressed state is just `isOpen`).
  const terminalRevealed =
    activePanel.isOpen &&
    activePanel.surfaces.find((s) => s.id === activePanel.activeSurfaceId)?.kind === 'terminal'

  // Tell main which agent backs the ON-SCREEN Workspace (TB5 #50) so the pool
  // protects it from idle/cap eviction — the Workspace the user is looking at is
  // never evicted out from under them. Null when the selection has no warm agent
  // (idle/connecting/error); main also protects any mid-turn agent independently.
  const selectedAgentId = agentIdOf(selected)
  useEffect(() => {
    void window.api.setActiveAgent(selectedAgentId)
  }, [selectedAgentId])

  // Per-Workspace rolled-up live status for the switcher badges — what flags a
  // BACKGROUND Workspace blocked on a permission prompt (the deferred TB2 finding).
  const wsFlags: Record<string, WorkspaceFlags> = {}
  for (const wid of connectedIds) {
    const wts = workspaceThreadStateFor(workspaceThreads, wid)
    wsFlags[wid] = workspaceFlags(wts?.live ?? NO_LIVE, statuses)
  }

  // The ONE unified Thread list (cold + live merged) for the SELECTED Workspace,
  // plus its New/delete affordances. A connected Workspace merges its live set; a
  // cold/idle one lists its persisted Threads (clicking replays them, no agent).
  let rows: UnifiedThreadRow[] = []
  let protectedThreadId: string | null = null
  if (selectedWs) {
    const cold = threadsForWorkspace(recents, selectedWs)
    if (selected.status === 'connected') {
      const conn = selected.thread
      const wts = workspaceThreadStateFor(workspaceThreads, selectedWs)
      rows = deriveUnifiedThreads({
        cold,
        // The connect-time eager Thread gets a sidebar row ONLY while the user is
        // actually IN it (the session stage + prewarm keep it around unprompted —
        // synthesizing its row there would plant a thread nobody created, exactly
        // what the new-session flow removes). User-minted drafts always show.
        live: liveMetasFor(conn, cold, wts, bots, nav.selectedThreadId === conn.threadId),
        liveThreadIds: wts?.live ?? new Set([conn.threadId]),
        statuses,
      })
      protectedThreadId = conn.threadId
    } else {
      rows = deriveUnifiedThreads({ cold, live: [], liveThreadIds: NO_LIVE, statuses })
    }
  }

  // The Bots section (#446): the records joined with their Threads' activity and
  // live status. Bots do NOT appear in the Thread list — `partitionBots` drops them
  // there — but they are still ordinary Threads underneath, which is why selecting
  // one is just `selectThreadInWorkspace`.
  const botRows = deriveBotRows({
    bots,
    workspaces: recents,
    statuses,
    seen: botsSeen,
    selectedThreadId: nav.selectedThreadId,
  })

  /**
   * Open a Bot from the sidebar section. It is the ORDINARY Thread-selection path —
   * which connects its Workspace if needed, hosts the Thread, and replays its
   * history — because a Bot's conversation IS an ordinary Thread conversation
   * (ADR-0027). Nothing Bot-specific happens here.
   */
  function selectBot(row: BotSidebarRow): void {
    selectThreadInWorkspace(row.workspaceId, row.bot.threadId)
  }

  /**
   * Who a Thread is, when it is a Bot — the conversation header's source (#446).
   * Null for every ordinary Thread, which is what keeps the Bot-ness out of the
   * conversation slice: it renders an identity it was handed, it never looks one up.
   */
  function botIdentityFor(threadId: string): BotIdentity | null {
    const bot = bots.find((b) => b.threadId === threadId)
    if (!bot) return null
    return {
      threadId: bot.threadId,
      name: bot.name,
      colour: bot.colour,
      description: bot.description,
      projectName: recents.find((w) => w.id === bot.workspaceId)?.displayName ?? '',
    }
  }

  /**
   * What the Bot header can DO (#447) — edit it, or start over. Assembled beside the
   * identity and for the same reason: the conversation slice renders what it is
   * handed and never reaches into the `bots` store itself.
   */
  function botActionsFor(bot: BotIdentity | null, workspaceId: string): BotHeaderActions | null {
    if (!bot) return null
    return {
      onEdit: () => botLifecycle.openForm({ mode: 'edit', threadId: bot.threadId }),
      onStartOver: () => void botLifecycle.startOver(bot, workspaceId),
      // Main refuses a mid-turn Start over (it would strand the running turn); the
      // button says so before the click rather than after it.
      busy: statuses[bot.threadId]?.streaming === true,
      // Only THIS Bot's refusal, so a message can never appear on the wrong header.
      error: botActionError?.threadId === bot.threadId ? botActionError.message : null,
      onDismissError: () => setBotActionError(null),
    }
  }

  /** The connected view for a Workspace (the controlled outlet). `busy` is the
   *  Workspace's rolled-up streaming flag (#86) — threaded to the Changes panel so the
   *  commit affordance is disabled while a turn is in flight (the v1 guard). Sign-out now
   *  lives in the Settings page (`AccountSettings`), not a banner atop the chat. */
  function renderConnected(conn: ThreadConnection, isActive: boolean, busy: boolean): ReactNode {
    const wts = workspaceThreadStateFor(workspaceThreads, conn.workspaceId)
    const cold = threadsForWorkspace(recents, conn.workspaceId)
    const activeId = wts?.active ?? conn.threadId
    const metas = [...liveMetasFor(conn, cold, wts, bots), ...cold]
    // The COLUMNS to render (V6): the Workspace's pane slots, left to right, each
    // resolved to its Thread. `panesOf` is the same array the chrome bar's tab strip
    // reads, so the columns and the tabs can never disagree about what is visible.
    // Route + seed per Thread via the same pure helpers the cold list uses: live-set
    // membership decides live-vs-cold; a session bound this session wins over the
    // persisted cursor.
    const liveIds = wts?.live ?? new Set([conn.threadId])
    const slotIds = panesOf(workspaceThreads, conn.workspaceId)
    const focusedId = slotIds.includes(activeId) ? activeId : (slotIds[0] ?? activeId)
    // Resolve the slots to Threads, ONCE per id: a slot whose Thread cannot be found
    // is dropped rather than substituted, because substituting the connection's
    // primary Thread would mount the same session in two columns (one conversation,
    // two composers, two live reducers on one ACP session). An empty result falls
    // back to that primary Thread, so the outlet is never blank.
    const resolved: ThreadMeta[] = []
    for (const threadId of slotIds.length > 0 ? slotIds : [activeId]) {
      if (resolved.some((meta) => meta.id === threadId)) continue
      const thread = metas.find((meta) => meta.id === threadId)
      if (thread) resolved.push(thread)
    }
    if (resolved.length === 0) resolved.push(synthConnectionMeta(conn))
    const panes: ConversationPane[] = resolved.map((thread) => {
      const bot = botIdentityFor(thread.id)
      return {
        thread,
        live: routeThreadSelection(thread, liveIds) === 'live',
        focused: thread.id === focusedId,
        seedSessionId: seedSessionId(thread, wts?.bound ?? {}),
        controls: resolveActiveControls(workspaceThreads, conn, thread.id, window.localStorage),
        // The standing intent a prompt carries to main's pre-prompt apply (#72, and
        // the restart-persisted model pick) — see ConversationPane.controlIntent.
        controlIntent: selectedFor(workspaceThreads, conn.workspaceId, thread.id),
        bot,
        botActions: botActionsFor(bot, conn.workspaceId),
        // Normally the Thread id; changed once by a "Start over" so the live view
        // remounts and drops the session it is holding (#447).
        conversationKey: conversationViewKey(thread.id, conversationEpochs),
      }
    })
    // Exactly one column is focused: if the focused slot was the one dropped above,
    // the first surviving column takes it (never zero, never two).
    if (!panes.some((pane) => pane.focused)) panes[0].focused = true

    function setThreadConfig(
      threadId: string,
      axis: ThreadConfigAxis,
      value: string,
      sessionId: string | null,
    ): void {
      if (sessionId) {
        controls.changeThreadConfig(conn.workspaceId, conn.agentId, threadId, axis, value, sessionId)
      } else {
        controls.preselectDraftConfig(conn.workspaceId, threadId, axis, value)
      }
    }

    function recordBoundThread(
      threadId: string,
      sessionId: string,
      boundControls: ThreadAgentControls | null,
      reassert = true,
    ): void {
      wtDispatch({ type: 'bind', workspaceId: conn.workspaceId, threadId, sessionId, controls: boundControls })
      if (!boundControls) return
      if (reassert) {
        // v2 residue: a bind with no per-Thread model intent (a mint path that never
        // seeded — a restored Side Thread, a Bot) inherits the Workspace's persisted
        // pick. Applied through the SAME validated re-assert loop — and seeded into the
        // cache too, so the display shows it and a later resume re-asserts it.
        const inherited = modelPickToSeed(
          selectedFor(workspaceThreads, conn.workspaceId, threadId),
          persistedModelPickFor(conn.workspaceId),
        )
        if (inherited) {
          wtDispatch({
            type: 'cache-selection',
            workspaceId: conn.workspaceId,
            threadId,
            axis: 'model',
            value: inherited,
          })
        }
        controls.reassertAfterResume(
          conn.workspaceId,
          conn.agentId,
          threadId,
          sessionId,
          boundControls,
          inherited,
        )
      }
      setWorkspaceControls(
        window.localStorage,
        workspaceControlsKey(conn.workspaceId, conn.workspaceDir),
        boundControls,
      )
    }

    function openSideThread(selection: MessageSelection): void {
      const threadId = crypto.randomUUID()
      const snapshot = snapshotSideDraftControls(
        resolveActiveControls(
          workspaceThreads,
          conn,
          selection.source.threadId,
          window.localStorage,
        ),
      )
      const axes: ThreadConfigAxis[] = ['mode', 'model', 'reasoningEffort']
      for (const axis of axes) {
        const value = snapshot[axis]
        if (value) controls.preselectDraftConfig(conn.workspaceId, threadId, axis, value)
      }
      // Inherit the Workspace's pick ONLY when the source Thread had no model of its own
      // (the snapshot pre-pick above must win; the helper's `selected` read can't see a
      // same-tick pre-pick, so the guard is the snapshot's own value).
      if (!snapshot.model) seedPersistedModelPick(conn.workspaceId, threadId)
      stageMessageSelectionContext(threadId, selection)
      openWorkspaceSideThreadSurface(conn.workspaceId, threadId)
    }

    function renderSideThread(threadId: string, lifecycle: SideThreadLifecycle): ReactNode {
      const sideThreadMeta = cold.find((thread) => thread.id === threadId)
      const sideThreadTitle = sideThreadMeta?.title ?? 'Side Thread'
      const sideControls = resolveActiveControls(
        workspaceThreads,
        conn,
        threadId,
        window.localStorage,
      )
      const controlIntent = selectedFor(workspaceThreads, conn.workspaceId, threadId)
      return (
        <Conversation
          key={threadId}
          stageSlot="side"
          thread={{
            agentId: conn.agentId,
            threadId,
            workspaceId: conn.workspaceId,
            workspaceDir: conn.workspaceDir,
            sessionId: sideThreadMeta
              ? seedSessionId(sideThreadMeta, wts?.bound ?? {})
              : (wts?.bound[threadId] ?? null),
            title: sideThreadTitle,
          }}
          modes={sideControls.modes}
          models={sideControls.models}
          reasoningEffort={sideControls.reasoningEffort}
          onSetConfig={(axis, value, sessionId) => setThreadConfig(threadId, axis, value, sessionId)}
          onAuthExpired={(authMethods) =>
            toSignInPanel(conn.workspaceId, conn.agentId, conn.workspaceDir, authMethods)
          }
          onBound={(sessionId, boundControls) => {
            // Main already validated/applied this Side Thread's pending intent before
            // emitting thread:bound, so do not race it with renderer-side reassertion.
            recordBoundThread(threadId, sessionId, boundControls, false)
            promoteWorkspaceSideThreadSurface(conn.workspaceId, threadId)
            promoteComposerDraftToPersistent(threadId)
          }}
          onAskInSideThread={openSideThread}
          controlIntent={controlIntent}
          autoFocusComposer
          skipInitialHydration={lifecycle === 'draft'}
        />
      )
    }

    return (
      // Key by agentId so per-Workspace state can't bleed across connections.
      // A controlled outlet now (TB3 #48): the sidebar drives selection; this just
      // renders App's chosen panes live or cold.
      <ConnectedWorkspace
        key={conn.agentId}
        connection={conn}
        panes={panes}
        isActive={isActive}
        busy={busy}
        onSetConfig={setThreadConfig}
        onBound={(threadId, sessionId, boundControls) =>
          recordBoundThread(threadId, sessionId, boundControls)
        }
        onFocusPane={(threadId) => focusPane(conn.workspaceId, threadId)}
        onAskInSideThread={openSideThread}
        renderSideThread={renderSideThread}
        getSideThreadTitle={(threadId) =>
          cold.find((thread) => thread.id === threadId)?.title ?? null
        }
        threadStatuses={statuses}
        onContinue={(threadId) => {
          wtDispatch({ type: 'open', workspaceId: conn.workspaceId, threadId })
          selectThreadInNavigation({ workspaceId: conn.workspaceId, threadId })
        }}
        onCloseCold={() => selectThreadInWorkspace(conn.workspaceId, conn.threadId)}
        onAuthExpired={(authMethods) => toSignInPanel(conn.workspaceId, conn.agentId, conn.workspaceDir, authMethods)}
      />
    )
  }

  // The outlet: every connected Workspace stays MOUNTED (hidden unless selected) so
  // its active Thread's turn keeps streaming and a switch-back is instant; the
  // selected Workspace's transient state (connecting / sign-in / error) or its cold
  // Thread renders inline. Routed off the nav selection, so cold clicks route right.
  //
  // Only the ACTIVE Thread per Workspace is mounted, but its sidebar indicators no
  // longer depend on that: main pushes per-Thread `streaming`/`needsAttention` for
  // ALL live Threads (#53), so a NON-active live sibling's in-flight turn or blocked
  // permission surfaces in the sidebar (and its delete gate) without a mounted view.
  // The on-demand Settings page (#130): a top-level outlet view, routed by the nav
  // reducer (`nav.view === 'settings'`), that hosts the env/CLI detection status the
  // sidebar gear used to toggle. It swaps the conversation/cold/empty outlet WITHOUT
  // unmounting the connected Workspaces — they stay mounted-but-hidden so a background
  // turn keeps streaming, and closing Settings returns to exactly the same view.
  // <main> is full-bleed now (the side panel reaches the window edges, t3code-style),
  // so each NON-connected view re-adds the old p-6 breathing room via a wrapper here;
  // the connected view spends it inside its chat column (ConnectedWorkspace) instead.
  const inSettings = nav.view === 'settings'
  // The session stage (docs/specs/session-stage.md): the screen New chat routes to.
  // A sibling routed outlet view, same contract as the others below — but note its
  // effect on `overlayView`: the kept-mounted connected Workspaces must hide behind
  // it too, and the install banner must NOT show over it (the stage's own
  // `needs-install` branch is the visible install surface there).
  const inNewSession = nav.view === 'new-session'
  // The Skills browser (#259): a sibling routed outlet view under the same
  // contract as Settings — connected Workspaces hide (not unmount) beneath it.
  const inSkills = nav.view === 'skills'
  // The Bot create/edit form (#447): a third routed outlet view under the SAME
  // keep-mounted contract — a Bot's conversation (or any other Workspace's turn)
  // keeps streaming underneath while its form is on screen, and Cancel returns to
  // exactly what was there. Not a Bots browsing view: no list, nothing to browse.
  //
  // An EDIT whose Bot no longer exists is not a form at all. A history entry can
  // outlive its Bot (Edit → Delete → Back), and rendering it would show an empty
  // "New Bot" offering to create one — a back arrow that proposes replacing the
  // teammate you just deleted (#447 review, D1). Falling through leaves the
  // conversation on screen, which is where Delete already landed the user.
  const botFormTarget = resolveBotFormTarget(nav.botForm ?? null, bots)
  const inBotForm = nav.view === 'bot-form' && botFormTarget !== null
  // The Routine editor (#471) — a fourth routed outlet view under the same
  // keep-mounted contract, opened from the Bot form's list and closing back onto
  // it. A target whose Bot is gone is not an editor at all, for the reason an edit
  // target whose Bot was deleted is not a Bot form (#447 review, D1).
  const routineFormTarget = resolveRoutineFormTarget(nav.routineForm ?? null, bots)
  const inRoutineForm = nav.view === 'routine-form' && routineFormTarget !== null
  const overlayView = inSettings || inSkills || inBotForm || inRoutineForm || inNewSession
  // Persistent missing-CLI banner (visibility is the pure `installBannerMessage`):
  // spans the shell under the window chrome so a selected Workspace / open Thread
  // still surfaces the missing toolchain; suppressed where the fuller guidance is
  // already on screen (the needs-install first-run outlet, Settings' Environment).
  const emptyOutletVisible =
    !overlayView && selected.status === 'idle' && !findSelectedThread(recents, nav)
  const installBanner = installBannerMessage({
    detect,
    inSettings,
    installOutletVisible: emptyOutletVisible,
  })

  // The session stage (docs/specs/session-stage.md): ONE element rendered by BOTH
  // of its two outlets — the `new-session` nav view (where New chat routes) and the
  // cold outlet's empty slot (the same screen at first open / after a clear).
  // `EmptyState` routes its first-run branches internally; the idle branch IS the
  // stage. The target project follows the New chat rule (selected, else most
  // recent). The composer is the session bar's own, so its controls come from the
  // SAME resolver a draft thread's picker uses — the connection's option lists
  // with the stage's cached picks overlaid, read against the PENDING thread id the
  // first prompt mints (a pick shows immediately and rides the mint); null until
  // the agent is warm (the pickers hide, not break). The `/` autocomplete reads
  // the Workspace's last-known command list.
  const sessionStageTargetId = nav.selectedWorkspaceId ?? recents[0]?.id ?? null
  const sessionStageConnection =
    sessionStageTargetId && connections[sessionStageTargetId]?.status === 'connected'
      ? connections[sessionStageTargetId].thread
      : null
  const sessionStageControls = sessionStageConnection
    ? resolveActiveControls(
        workspaceThreads,
        sessionStageConnection,
        stageDraftIdRef.current,
        window.localStorage,
      )
    : null
  const sessionStage = (
    <EmptyState
      state={firstRunState(detect, recents, { hasSshHosts: sessionHosts.hosts.length > 0 })}
      detect={detect}
      loading={loading}
      opening={opening}
      workspaces={recents}
      selectedWorkspaceId={sessionStageTargetId}
      connect={selectedConnection(connections, sessionStageTargetId)}
      agentId={sessionStageConnection?.agentId ?? ''}
      controls={sessionStageControls}
      commands={
        sessionStageTargetId ? getWorkspaceCommands(window.localStorage, sessionStageTargetId) : []
      }
      onStartChat={startChatFromEmptyState}
      onRecheck={() => void runDetect()}
      onOpenProject={() => void openProject()}
      onSetConfig={preselectStageDraftConfig}
      onPickWorkspace={pickProjectFromSessionStage}
      onClearWorkspace={() => navDispatch({ type: 'clear' })}
      onRetryConnect={() => {
        if (sessionStageTargetId) void connectWorkspace(sessionStageTargetId)
      }}
    />
  )
  const outlet = (
    <>
      {connectedIds.map((wid) => {
        const conn = connections[wid]
        if (conn.status !== 'connected') return null
        return (
          // h-full: complete the height chain from <main> down to `.conv` (100%)
          // so the transcript scrolls internally and the Composer stays pinned.
          <div key={wid} className="h-full" hidden={overlayView || wid !== selectedWs}>
            {renderConnected(conn.thread, !overlayView && wid === selectedWs, wsFlags[wid]?.streaming ?? false)}
          </div>
        )
      })}
        {/* One Suspense boundary for the ROUTED overlay views — Settings, Skills, the
            Bot form, the Routine editor. Each is a `lazy` chunk (see the declarations
            after the imports), so opening one fetches its code first; the fallback
            reproduces the overlay's own padding, so the chrome bar and sidebar never
            move while it loads. Everything outside this boundary — the keep-mounted
            connected Workspaces above and the cold/transient outlet below — is static
            and never suspends. */}
        <Suspense fallback={<div className="p-6" aria-busy="true" />}>
          {inSettings ? (
            <div className="p-6">
              <SettingsView
              detect={detect}
              loading={loading}
              onRecheck={() => void runDetect()}
              onClose={() => navDispatch({ type: 'close-settings' })}
              account={
                // The signed-in account for the selected Workspace's warm agent, when
                // one is connected — else null (Account shows "not connected"). Guarded
                // behind the connected check so `selected.thread` is safe to read.
                selected.status === 'connected'
                  ? {
                      agentId: selected.thread.agentId,
                      authMethods: selected.thread.authMethods,
                      signOutAvailable: selected.thread.signOutAvailable,
                    }
                  : null
              }
              onSignedOut={(authMethods) => {
                // After sign-out drop that Workspace to its sign-in panel (same warm
                // agent) and close Settings, landing the user on the sign-in view.
                if (selected.status !== 'connected') return
                toSignInPanel(
                  selected.thread.workspaceId,
                  selected.thread.agentId,
                  selected.thread.workspaceDir,
                  authMethods,
                )
                navDispatch({ type: 'close-settings' })
              }}
            />
            </div>
          ) : inBotForm && botFormTarget ? (
            <div className="p-6">
              <BotFormView
                // Keyed by the WHOLE target so switching from create to edit, between
                // two Bots, or between two Projects starts a fresh form rather than
                // leaving a mounted one seeded from the target it opened with.
                key={
                  botFormTarget.mode === 'edit'
                    ? `edit:${botFormTarget.threadId}`
                    : `create:${botFormTarget.workspaceId ?? ''}`
                }
                target={botFormTarget}
                bots={bots}
                workspaces={recents}
                onCreate={botLifecycle.createBot}
                onSave={botLifecycle.saveBot}
                onDelete={botLifecycle.deleteBot}
                onClose={() => navDispatch({ type: 'close-bot-form' })}
                routines={(bot) => (
                  <Suspense fallback={null}>
                    <RoutinesSection
                      threadId={bot.threadId}
                      routines={routines.routines}
                      onAdd={() =>
                        navDispatch({
                          type: 'open-routine-form',
                          target: { mode: 'create', threadId: bot.threadId },
                        })
                      }
                      onEdit={(routineId) =>
                        navDispatch({
                          type: 'open-routine-form',
                          target: { mode: 'edit', threadId: bot.threadId, routineId },
                        })
                      }
                      // Pause / resume and the repair are one-field writes, so they happen
                      // from the row rather than costing a trip through the editor. Each
                      // resolves with the problems to SHOW (#447 review, D2) — a refused
                      // write must never be a console line alone.
                      onSetActive={async (routine, active) => {
                        const result = await routines.updateRoutine({ id: routine.id, active })
                        return result.ok ? [] : result.problems
                      }}
                      onAllowCommand={async (routine, command) => {
                        const result = await routines.updateRoutine({
                          id: routine.id,
                          // The exact invocation the gate refused, appended to what the
                          // user already listed. Never seeded, never rewritten (ADR-0028
                          // part 4): this is the one explicit action that widens the list.
                          allowedCommands: [...routine.allowedCommands, command],
                        })
                        return result.ok ? [] : result.problems
                      }}
                      onDelete={async (routine) =>
                        (await routines.deleteRoutine(routine.id))
                          ? []
                          : ['That routine could not be deleted.']
                      }
                    />
                  </Suspense>
                )}
              />
            </div>
          ) : inRoutineForm && routineFormTarget ? (
            <div className="p-6">
              <RoutineFormView
                // Keyed by the WHOLE target, like the Bot form: switching between two
                // routines starts a fresh editor rather than re-seeding a mounted one.
                key={
                  routineFormTarget.mode === 'edit'
                    ? `edit:${routineFormTarget.routineId}`
                    : `create:${routineFormTarget.threadId}`
                }
                target={routineFormTarget}
                routines={routines.routines}
                botName={bots.find((b) => b.threadId === routineFormTarget.threadId)?.name ?? 'This Bot'}
                onCreate={routines.createRoutine}
                onSave={routines.updateRoutine}
                onDelete={async (routine) =>
                  (await routines.deleteRoutine(routine.id))
                    ? // A delete leaves nothing to edit, so the editor closes onto the
                      // Bot form the routine was listed in.
                      (navDispatch({ type: 'close-routine-form' }), [])
                    : ['That routine could not be deleted.']
                }
                onClose={() => navDispatch({ type: 'close-routine-form' })}
              />
            </div>
          ) : inSkills ? (
            <div className="p-6">
              <SkillsView
                // The selected Workspace's dir feeds the PROJECT skill dirs; null =
                // global skills only (nothing selected). Cold metadata is enough —
                // no agent/connection is involved in listing skills (#259).
                workspaceDir={recents.find((w) => w.id === selectedWs)?.dir ?? null}
                workspaceName={recents.find((w) => w.id === selectedWs)?.displayName ?? null}
                onClose={() => navDispatch({ type: 'close-skills' })}
              />
            </div>
          ) : inNewSession ? (
            // The session stage's routed view (docs/specs/session-stage.md): the
            // same element the cold outlet's empty slot renders, so New chat's
            // target and first open show ONE screen.
            <div className="h-full p-6">{sessionStage}</div>
          ) : selected.status === 'connected' ? null : ( // connected: rendered (visible) in the keep-mounted map above
            // h-full so a cold Thread's `.conv` (height: 100%) keeps its internal scroll.
            <div className="h-full p-6">
              {selected.status !== 'idle' ? (
                <TransientOutlet
                  connect={selected}
                  onContinueToThread={(agentId) => void continueToThread(selectedWs ?? '', agentId)}
                  onRetry={() => selectedWs && void connectWorkspace(selectedWs)}
                  onRestartAgent={(agentId) => selectedWs && void restartAgent(selectedWs, agentId)}
                />
              ) : (
                <ColdOutlet
                  recents={recents}
                  nav={nav}
                  onClose={() => navDispatch({ type: 'clear' })}
                  onContinue={(thread) => void continueColdThread(thread)}
                  // The session stage — the SAME element the routed `new-session`
                  // view renders, so the cold outlet's empty slot and New chat's
                  // target are one screen, not two variants of one.
                  empty={sessionStage}
                />
              )}
            </div>
          )}
        </Suspense>
    </>
  )

  /**
   * The window's LAYOUT verbs, rendered into the chrome bar's right cluster (V6).
   * They used to be the right half of the legacy #113 header, which the bar replaces:
   * open the Workspace in the first detected editor (#252, epic #178), toggle the side
   * panel, reveal the terminal (ADR-0014). ONE scoping rule for the group — enabled
   * when a Workspace is selected, disabled otherwise (never a silent no-op).
   */
  const chromeActions = (
    <div className="flex items-center gap-0.5">
      <OpenInEditorButton workspaceId={selectedWs} />
      <IconButton
        size="icon-sm"
        aria-label={activePanel.isOpen ? 'Close side panel' : 'Open side panel'}
        title={
          selectedWs
            ? activePanel.isOpen
              ? 'Close side panel'
              : 'Open side panel'
            : 'Side panel — select a project first'
        }
        aria-pressed={activePanel.isOpen}
        disabled={!selectedWs}
        className={activePanel.isOpen ? 'bg-primary/15 text-primary' : undefined}
        onClick={() => {
          if (selectedWs) toggleWorkspacePanelVisibility(selectedWs)
        }}
      >
        <PanelRight className="size-4" aria-hidden />
      </IconButton>
      {/* Reveal/hide the Workspace terminal (ADR-0014): re-activates an existing
          terminal tab or spawns the first — the same op as the ⌘J chord. */}
      <IconButton
        size="icon-sm"
        aria-label={terminalRevealed ? 'Hide terminal' : 'Show terminal'}
        title={
          selectedWs
            ? terminalRevealed
              ? 'Hide terminal (⌘J)'
              : 'Terminal (⌘J)'
            : 'Terminal — select a project first'
        }
        aria-pressed={terminalRevealed}
        disabled={!selectedWs}
        className={terminalRevealed ? 'bg-primary/15 text-primary' : undefined}
        onClick={() => {
          if (selectedWs) toggleWorkspaceTerminalSurface(selectedWs)
        }}
      >
        <Terminal className="size-4" aria-hidden />
      </IconButton>
    </div>
  )

  return (
    <div
      className="relative z-0 flex h-screen flex-col bg-background text-foreground"
      // The app canvas is the surface the Prism key-light wash is painted on
      // (theme/prism-surfaces.css); it is a no-op until a palette is armed.
      data-prism-surface="canvas"
    >
      {/* The liquid-glass wave's residual aurora (theme/liquid-glass.css): one
          dimmed spectrum wash under EVERY view, so the hero → thread transition
          keeps a single light instead of cutting to bare canvas, and glass
          surfaces anywhere in the app always have something worth bending.
          The root's `relative z-0` makes it the stacking context, so the
          aurora's negative z sits it over the canvas paint but under all
          content. */}
      <div
        aria-hidden
        data-glisse-backdrop=""
        className="liquid-aurora liquid-aurora--canvas pointer-events-none absolute inset-0 -z-10"
      />
      {/* ═══ ONE top strip (V6) ═════════════════════════════════════════════════════
          The frameless window's chrome bar (chrome/ChromeBar.tsx) is now the app's
          only header: V1's bar, fed the sidebar toggle, the nav-history pair and the
          layout verbs above, having retired the legacy #113 header it used to sit
          under. The brand wordmark went with that header — the reference Vibe Desktop
          chrome has none either, and the sidebar's Projects identity carries it.
          ══════════════════════════════════════════════════════════════════════════ */}
      {installBanner && (
        <InstallBanner message={installBanner} loading={loading} onRecheck={() => void runDetect()} />
      )}

      <Shell
        collapsed={sidebarLayout.collapsed}
        overlay={sidebarLayout.overlay}
        peekHoverProps={sidebarPeek.hoverProps}
        workspaces={recents}
        nav={nav}
        workspaceFlags={wsFlags}
        rows={rows}
        panes={panesOf(workspaceThreads, selectedWs)}
        botRows={botRows}
        protectedThreadId={protectedThreadId}
        outlet={outlet}
        opening={opening}
        onOpenProject={() => void openProject()}
        onNewThread={startNewChat}
        onSelectBot={selectBot}
        // The section's ＋ (and its empty-state CTA) — the create affordance that
        // works in EVERY state, including with a Bot conversation open (#447).
        onCreateBot={() =>
          botLifecycle.openForm({ mode: 'create', workspaceId: nav.selectedWorkspaceId })
        }
        actions={{
          selectThread: selectThreadInWorkspace,
          newThreadInWorkspace,
          deleteThread: actions.deleteThread,
          removeWorkspace: actions.removeWorkspace,
          setThreadFlags: actions.setThreadFlags,
          renameThread: actions.renameThread,
        }}
        onOpenSettings={() => navDispatch({ type: 'open-settings' })}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSkills={() => navDispatch({ type: 'open-skills' })}
        // The chrome bar's own verbs (V6): it took over the retired #113 header.
        onToggleSidebar={toggleSidebar}
        onNavBack={() => goNavHistory('history-back')}
        onNavForward={() => goNavHistory('history-forward')}
        canGoBack={navHistory.past.length > 0}
        canGoForward={navHistory.future.length > 0}
        onToggleSplit={toggleSplitPane}
        onSelectTab={selectTabThread}
        onOpenInOtherPane={openThreadInOtherPane}
        chromeActions={chromeActions}
      />

      {/* The ⌘K palette is its own chunk: the chord is handled here, so pressing it
          before the chunk has arrived still opens the palette (one tick later). */}
      <Suspense fallback={null}>
        <SearchPalette
          open={searchOpen}
          onOpenChange={setSearchOpen}
          onSelectThread={selectThreadInWorkspace}
        />
      </Suspense>
    </div>
  )
}

/**
 * The metas for a Workspace's live Threads (TB3 #48), feeding the unified-list
 * merge. A live Thread already in the cold list reuses that meta; one not yet
 * persisted is synthesized so it shows immediately — the agent's auto-opened Thread
 * (before the metadata refresh lands) or a freshly minted draft (its bound session,
 * if any, seeds its live view).
 */
function liveMetasFor(
  conn: ThreadConnection,
  cold: ThreadMeta[],
  wts: WorkspaceThreadState | null,
  bots: readonly BotRecord[],
  includeConnectionThread = true,
): ThreadMeta[] {
  const byId = new Map(cold.map((t) => [t.id, t]))
  const ids = wts ? wts.live : new Set([conn.threadId])
  const metas: ThreadMeta[] = []
  for (const id of ids) {
    const existing = byId.get(id)
    if (existing) metas.push(existing)
    else if (id === conn.threadId && includeConnectionThread)
      metas.push(synthConnectionMeta(conn))
    else
      metas.push({
        id,
        workspaceId: conn.workspaceId,
        sessionId: wts?.bound[id] ?? null,
        title: null,
        createdAt: 0,
        lastActiveAt: 0,
      })
  }
  // Every meta main lists carries the Bot mark; the two synthesized above do not,
  // and an unmarked Bot is one `partitionBots` cannot drop from the Thread list
  // (#447 — see `markBotMeta`). A cold meta is returned untouched.
  return metas.map((meta) => markBotMeta(meta, bots))
}

/**
 * The Routine editor target to actually RENDER, or null (#471) — the same rule as
 * the Bot form's, one level down: nav history can carry an editor for a routine on
 * a Bot that has since been deleted, and a form pointing at a Bot that is gone can
 * only write a routine nothing will ever run.
 */
function resolveRoutineFormTarget(
  target: RoutineFormTarget | null,
  bots: readonly BotRecord[],
): RoutineFormTarget | null {
  if (!target) return null
  return bots.some((bot) => bot.threadId === target.threadId) ? target : null
}

/**
 * The Bot form target to actually RENDER, or null (#447 review, D1).
 *
 * A create target always resolves — the form picks its Project. An edit target has
 * to name a Bot that still exists: nav history can carry one whose record has since
 * been deleted, and a form that silently degrades from "Edit Rex" to "New Bot" is
 * the back arrow offering to replace the teammate you just removed.
 */
function resolveBotFormTarget(
  target: BotFormTarget | null,
  bots: readonly BotRecord[],
): BotFormTarget | null {
  if (!target) return null
  if (target.mode === 'create') return target
  return bots.some((bot) => bot.threadId === target.threadId) ? target : null
}

/** Synthesize the connection's auto-opened Thread meta (when the list lags). */
function synthConnectionMeta(conn: ThreadConnection): ThreadMeta {
  return {
    id: conn.threadId,
    workspaceId: conn.workspaceId,
    sessionId: conn.sessionId,
    title: conn.title,
    createdAt: 0,
    lastActiveAt: 0,
  }
}

/**
 * The pool-minted `agentId` a `startThread` result carries, when any — present on
 * a connected (`thread.agentId`) or not-signed-in (`agentId`) result, absent on a
 * non-auth error (main already disposed that agent). Used to dispose a warm agent
 * the renderer can't key when the Workspace record couldn't be resolved.
 */
function agentIdOfResult(result: StartThreadResult): string | null {
  if (result.ok) return result.thread.agentId
  if (result.kind === 'not-signed-in') return result.agentId
  return null
}

/** The persisted Threads under a connected Workspace (by minted id), for its list (TB5). */
function threadsForWorkspace(recents: ListMetadataResult, workspaceId: string): ThreadMeta[] {
  return recents.find((w) => w.id === workspaceId)?.threads ?? []
}
