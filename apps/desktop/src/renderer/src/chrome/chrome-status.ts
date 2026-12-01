import type { WorkspaceFlags } from '../shell/workspace-nav'
import type { UnifiedThreadRow } from '../shell/unified-threads'

/**
 * The chrome bar's status pill (v2, V1) — the app's existing connection state, read
 * without a new source of truth.
 *
 * The bar sits ABOVE the two-pane shell and receives what the sidebar already gets:
 * `workspaceFlags` (one entry per CONNECTED Workspace — App builds it from
 * `connectedWorkspaceIds`, so a key's presence IS "this Workspace's agent is warm and
 * signed in") and the selected Workspace's unified rows (their live flags are the same
 * per-Thread status registry the sidebar badges read). Between the two, the pill can
 * say whether the Workspace on screen is local-and-ready, mid-turn, or waiting on the
 * user — which is exactly what the reference "Local" pill communicates.
 */

/** What the pill is saying — one visual tone per meaning, never a colour alone. */
export type ChromeStatusTone = 'local' | 'working' | 'attention' | 'offline' | 'empty'

export interface ChromeStatus {
  tone: ChromeStatusTone
  /** The pill's text: two to three words, monospace micro-label scale. */
  label: string
  /** Longer sentence for the pill's `title` / screen-reader description. */
  detail: string
}

/**
 * Resolve the pill for the Workspace on screen. Order matters: a pending permission
 * prompt outranks "working" (the turn is BLOCKED, not busy — that is the whole point
 * of the attention tone), and "working" outranks the plain connected state.
 */
export function resolveChromeStatus(args: {
  selectedWorkspaceId: string | null
  workspaceFlags: Readonly<Record<string, WorkspaceFlags>>
  rows: readonly UnifiedThreadRow[]
}): ChromeStatus {
  const { selectedWorkspaceId, workspaceFlags, rows } = args
  if (!selectedWorkspaceId) {
    return { tone: 'empty', label: 'No project', detail: 'No project selected' }
  }
  const flags = workspaceFlags[selectedWorkspaceId]
  if (!flags) {
    return {
      tone: 'offline',
      label: 'Idle',
      detail: 'This project has no live agent — the next prompt starts one',
    }
  }
  // The per-Thread flags are the authority when they are more specific than the
  // Workspace roll-up: a blocked Thread in a background tab still blocks on you.
  const attention = rows.some((row) => row.needsAttention)
  const streaming = rows.some((row) => row.streaming)
  if (flags.needsAttention || attention) {
    return {
      tone: 'attention',
      label: 'Needs you',
      detail: 'A permission request is waiting for your answer',
    }
  }
  if (flags.streaming || streaming) {
    return { tone: 'working', label: 'Working', detail: 'The agent is running a turn' }
  }
  return { tone: 'local', label: 'Local', detail: 'Connected to the local Vibe agent' }
}
