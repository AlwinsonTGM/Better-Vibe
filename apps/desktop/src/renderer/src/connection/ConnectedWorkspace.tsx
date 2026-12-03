import { Fragment, useState, type JSX, type ReactNode } from 'react'
import type {
  AuthMethod,
  ThreadAgentControls,
  ThreadConfigAxis,
  ThreadConnection,
  ThreadControlIntent,
  ThreadMeta,
} from '../../../shared/ipc'
import type { BotHeaderActions, BotIdentity } from '../bots/BotHeader'
import { panePanelId, paneTabId } from '../chrome/chrome-tabs'
import { ColdThread } from '../conversation/ColdThread'
import { Conversation } from '../conversation/Conversation'
import type { MessageSelection } from '../conversation/message-selection'
import type { ThreadStatusMap } from '../conversation/thread-status'
import { cn } from '../lib/utils'
import { SurfacePanel } from '../side-panel/SurfacePanel'
import type { SideThreadLifecycle } from '../side-panel/side-panel-store'
import { SplitDivider } from './SplitDivider'
import { getSplitRatio, setSplitRatio } from './split-ratio-store'

/**
 * One conversation COLUMN (V6): a Thread shown beside its neighbour in split view, or
 * alone. App builds these from `workspace-threads`' `panes`, one entry per slot, left
 * to right — so the columns and the chrome bar's tabs are two readings of ONE array
 * and cannot disagree about what is on screen.
 *
 * Everything a column owns is per Thread: its bound session, its reducer (transcript,
 * turn state, usage), its composer and follow-up queue, its Vial and companion strip.
 * These are the SAME props one Thread used to receive when only one could be mounted,
 * which is why two columns can stream at once without touching each other.
 */
export interface ConversationPane {
  /** The Thread this column shows. */
  thread: ThreadMeta
  /** Whether it is hosted live on this session's agent (vs a cold replay). */
  live: boolean
  /** Whether this column is the FOCUSED one — where prompts and approvals land. */
  focused: boolean
  /** The session to seed a live view with (bound-this-session wins over the cursor). */
  seedSessionId: string | null
  /** This Thread's OWN agent-controls (#70), or null when none are seeded yet. */
  controls: ThreadAgentControls | null
  /**
   * The Thread's cached control INTENT (#72 + the restart-persisted model pick): what a
   * prompt carries so MAIN applies it to the minted/resumed session BEFORE the turn
   * runs — the same pre-prompt apply Side Threads have always had. Without it, a
   * main pane's first prompt raced its own bind re-assert, so a seeded model pick
   * landed one turn late after a restart.
   */
  controlIntent: ThreadControlIntent
  /** Who this Thread is when it belongs to a Mistro Bot (#446), else null. */
  bot: BotIdentity | null
  /** Edit / Start over for that Bot (#447); null for an ordinary Thread. */
  botActions: BotHeaderActions | null
  /** The key the live view mounts under (the Thread id, or its reset epoch). */
  conversationKey: string
}

/**
 * A connected Workspace's conversation OUTLET (ADR-0006, TB3 #48; panes V6). It no
 * longer owns a Thread switcher or any selection/live-state — those are lifted to App
 * (the unified sidebar drives selection; `workspace-threads` holds the per-Workspace
 * live set, bound sessions, pane slots and focused Thread). This is a thin CONTROLLED
 * view: given the connection and the App-chosen panes, it renders each one live
 * (`Conversation`, binding its draft session on the first prompt) or, when the Thread
 * isn't hosted on this session's agent, read-only from JSONL (`ColdThread`).
 *
 * SPLIT VIEW is just the same column rendered twice: two panes sit side by side under
 * one shared side panel, divided by a draggable seam (`SplitDivider`, V7) that carries
 * the user's width ratio — persisted per window in localStorage (`split-ratio-store`)
 * and honoured on every remount, so the layout survives a Workspace switch, a reload
 * and an app restart. More than two is refused upstream (`MAX_PANES`) — the third
 * session stays a tab.
 *
 * It stays MOUNTED (hidden) for a background Workspace so its turn keeps streaming.
 * The sidebar's per-Thread streaming / needs-attention indicators no longer depend on
 * this view reporting up: main pushes per-Thread status for ALL live Threads (#53).
 *
 * Agent controls (#70): each pane's OWN Mode/Model/Reasoning-effort come in on its
 * `ConversationPane`, sourced PER Thread from `workspace-threads`, so two columns can
 * run different models and switching one never moves the other's chips.
 */
export function ConnectedWorkspace({
  connection,
  panes,
  isActive,
  busy,
  onSetConfig,
  onBound,
  onFocusPane,
  onContinue,
  onCloseCold,
  onAuthExpired,
  onAskInSideThread,
  renderSideThread,
  getSideThreadTitle,
  threadStatuses,
}: {
  connection: ThreadConnection
  /** The columns to render, left to right (App's panes; 1 = no split, 2 = split). */
  panes: readonly ConversationPane[]
  /**
   * Whether this is the ON-SCREEN Workspace (#84). A background Workspace stays
   * mounted (hidden), so the Changes panel gates its git-status subscription on this
   * — not mere mount — to keep streaming active-Workspace-only (one watcher + fetch).
   */
  isActive: boolean
  /**
   * Whether this Workspace has a streaming turn (#86). Threaded to the Changes panel:
   * the agent can `git commit` itself mid-turn, so the v1 concurrency guard disables the
   * user's commit affordance while `busy` (no concurrent user+agent commit; status
   * re-reads at turn end).
   */
  busy: boolean
  /** Change an agent control on ONE pane's Thread (#66/#70, ADR-0007). */
  onSetConfig: (
    threadId: string,
    axis: ThreadConfigAxis,
    value: string,
    sessionId: string | null,
  ) => void
  /** A draft's first prompt bound its session — lift it (and its controls) to App. */
  onBound: (threadId: string, sessionId: string, controls: ThreadAgentControls | null) => void
  /**
   * Point focus at a column. Fired on pointer-down anywhere in a pane, so clicking into
   * the right-hand conversation (its transcript, its composer) moves prompts, approvals
   * and the tab strip's current tab there in one step — the guard that keeps a prompt
   * from being sent to the column the user is no longer looking at.
   */
  onFocusPane: (threadId: string) => void
  /** Promote a (cold) pane's Thread to live (Continue) — App hosts + reselects it. */
  onContinue: (threadId: string) => void
  /** Back out of a cold view to the connection's primary live Thread. */
  onCloseCold: () => void
  /** Mid-session expiry (-32000): route to in-place re-auth with these methods. */
  onAuthExpired: (authMethods: AuthMethod[]) => void
  /** Open a renderer-only Side Draft from a selection without changing primary navigation. */
  onAskInSideThread: (selection: MessageSelection) => void
  /** Render the active Side Thread Surface using the Workspace's existing connection. */
  renderSideThread: (threadId: string, lifecycle: SideThreadLifecycle) => ReactNode
  /** Resolve the latest persisted Vibe title for a durable Side Thread tab. */
  getSideThreadTitle: (threadId: string) => string | null
  /** Main-authored per-Thread status projected into Side Thread Surface tabs. */
  threadStatuses: ThreadStatusMap
}): JSX.Element {
  const focused = panes.find((pane) => pane.focused) ?? panes[0]
  // The split view's width ratio (V7), read from localStorage on mount so a remount — a
  // Workspace switch, a reload, a restart — restores the layout the user dragged to.
  const [ratio, setRatio] = useState(() => getSplitRatio(window.localStorage))
  const split = panes.length > 1
  /** Persist the settled ratio (a drag end, a keystroke); best-effort by design. */
  function commitRatio(next: number): void {
    setSplitRatio(window.localStorage, next)
  }
  return (
    // h-full on the row + chat column completes the height chain from <main> down to
    // `.conv` (100%): the transcript scrolls internally and the Composer pins to the
    // bottom. The row is FULL-BLEED (t3code): each chat column carries the p-6 that
    // <main> used to, and the panel sits flush against them — the split seam (or, with
    // one column, the panel's border-l) is the separator — stretching to the window
    // edges.
    <div className="flex h-full min-h-0 flex-1">
      {panes.map((pane, slot) => (
        <Fragment key={pane.conversationKey}>
          {/* The draggable seam (V7), only in split view and only before the right-hand
              column: it owns the divider the columns used to draw as a border, and
              carries the persisted ratio into the columns' flex growth below. */}
          {split && slot > 0 && (
            <SplitDivider ratio={ratio} onChange={setRatio} onCommit={commitRatio} />
          )}
          <section
            id={panePanelId(pane.thread.id)}
            role="tabpanel"
            aria-labelledby={paneTabId(pane.thread.id)}
            // The focused pane is a tab stop so Tab from the tab strip lands in the
            // column the user is working in; the others are reachable only by clicking
            // (or by focusing them, which makes them the focused pane).
            tabIndex={pane.focused ? 0 : -1}
            data-pane-slot={slot}
            data-pane-focused={pane.focused || undefined}
            // The user's width ratio, as flex growth over the two columns' `flex-1`
            // basis: the seam moves the split, and both columns keep their minimum at 0
            // so neither can overflow the row.
            style={split ? { flexGrow: slot === 0 ? ratio : 1 - ratio } : undefined}
            // Capture phase: the column takes focus BEFORE the click reaches a composer,
            // so the first keystroke of a click-into-the-other-pane never goes to the
            // wrong Thread's session.
            onPointerDownCapture={() => {
              if (!pane.focused) onFocusPane(pane.thread.id)
            }}
            className={cn(
              'flex h-full min-h-0 min-w-0 flex-1 flex-col gap-3 p-6 outline-none',
              // The column arrives on Prism's everyday spring (`motion-tokens.css`): the
              // section is keyed by `conversationKey`, so loading another Thread into this
              // column remounts it and the arrival plays — that is the tab switch's motion.
              'bv-pane-enter',
              // An accent seam around the focused one: in split view the active column
              // must be readable at a glance.
              pane.focused && split
                ? 'shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--bv-primary)_28%,transparent)]'
                : undefined,
            )}
          >
            {pane.live ? (
              <Conversation
                key={pane.conversationKey}
                stageSlot={slot === 1 ? 1 : 0}
                thread={{
                  agentId: connection.agentId,
                  threadId: pane.thread.id,
                  workspaceId: connection.workspaceId,
                  workspaceDir: connection.workspaceDir,
                  sessionId: pane.seedSessionId,
                  title: pane.thread.title,
                }}
                bot={pane.bot}
                botActions={pane.botActions}
                // A Bot's behaviour is its profile (ADR-0027 decision 5), so it gets no
                // Mode / Model / Reasoning-effort picker: the Mode axis is exactly where
                // its persona is selected, and a picker there is a one-click way to
                // silently switch off the personality the user configured.
                modes={pane.bot ? null : (pane.controls?.modes ?? null)}
                models={pane.bot ? null : (pane.controls?.models ?? null)}
                reasoningEffort={pane.bot ? null : (pane.controls?.reasoningEffort ?? null)}
                onSetConfig={(axis, value, sessionId) =>
                  onSetConfig(pane.thread.id, axis, value, sessionId)
                }
                onAuthExpired={onAuthExpired}
                onBound={(sessionId, boundControls) =>
                  onBound(pane.thread.id, sessionId, boundControls)
                }
                // The Thread's standing intent, so main applies it pre-prompt (the
                // bind re-assert then no-ops on the already-matching values).
                controlIntent={pane.controlIntent}
                // A background Workspace stays mounted for streaming, but selection UI
                // portals outside its hidden wrapper. Only the on-screen owner may mount it.
                onAskInSideThread={isActive ? onAskInSideThread : undefined}
              />
            ) : (
              <ColdThread
                key={pane.thread.id}
                thread={pane.thread}
                onClose={onCloseCold}
                onContinue={() => onContinue(pane.thread.id)}
              />
            )}
          </section>
        </Fragment>
      ))}
      {/* The right side panel (#193, ADR-0013): a t3code Sheet/tab surface stack, header-
          toggled and closed by default. Open Surfaces show as tabs (Review re-homes the
          streamed git panel #84 active-Workspace-only; Files is the slice-2 placeholder);
          zero open shows the launcher cards. Owns its per-Workspace state via the shared
          side-panel-store; stays mounted while closed so ⌘P/⌃⇧G can open it.
          It stays ONE panel per Workspace, not one per column: a Surface (a terminal, a
          diff) belongs to the project, and the FOCUSED column's Thread is the one it
          reports on (`activeThreadId`). */}
      <SurfacePanel
        workspaceId={connection.workspaceId}
        workspaceDir={connection.workspaceDir}
        agentId={connection.agentId}
        activeThreadId={focused?.thread.id ?? connection.threadId}
        isActive={isActive}
        busy={busy}
        renderSideThread={renderSideThread}
        getSideThreadTitle={getSideThreadTitle}
        threadStatuses={threadStatuses}
      />
    </div>
  )
}
