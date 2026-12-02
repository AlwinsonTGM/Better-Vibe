import type { UnifiedThreadRow } from '../shell/unified-threads'

/**
 * The chrome bar's tab strip (v2, V1; panes added by V6) — the ONE pure decision
 * about which Threads are "open", which column each one occupies, and which one is
 * focused.
 *
 * The app has no tab model of its own: a Thread list is a Workspace's whole history,
 * which is the wrong thing to put in a 44px strip (a project with 200 threads would
 * push the window controls off screen). So the strip shows the OPEN ones — the Threads
 * hosted on this session's warm agent (`row.live`) — plus the SELECTED Thread when it
 * is not live (a cold Thread replayed from disk is still the tab you are looking at,
 * and a strip without it would hide the active conversation).
 *
 * ORDER is decided here, not in the bar (V1's watch-item): the visible PANE columns
 * first, left to right, then every other open Thread in the unified list's order.
 * Selection never re-sorts the strip — focusing the right-hand column must not move
 * its tab across the strip — which is what makes the strip predictable with two
 * columns on screen.
 *
 * Everything past `max` collapses into a `+N` count, so the strip's width is bounded
 * by the model and not by the Workspace's history.
 */

/** How many tabs fit before the strip folds the rest into a `+N` badge. */
export const CHROME_MAX_TABS = 6

export interface ChromeTab {
  threadId: string
  /** One line, trimmed for a tab: a Thread with no title yet shows a placeholder. */
  title: string
  /** Hosted on this session's agent — the "open" set the strip is built from. */
  live: boolean
  /** A turn is in flight: the tab shows a working dot. */
  streaming: boolean
  /** A permission request is pending: the tab shows the attention tone. */
  needsAttention: boolean
  /** The Thread currently on screen: the one tab drawn in `.bv-glass`. */
  active: boolean
  /**
   * The pane slot (0 = left column, 1 = right column) this tab is displayed in, or
   * null when the Thread is open but has no column (tab-only, beyond `MAX_PANES`).
   * The slot is a position, not a promise: clicking a tab-only tab loads it into the
   * FOCUSED column's slot.
   */
  pane: number | null
}

export interface ChromeTabs {
  tabs: ChromeTab[]
  /** How many open Threads did not fit in the strip (0 = everything is shown). */
  overflow: number
}

/** The placeholder title for a Thread the agent has not named yet. */
export const UNTITLED_TAB = 'New chat'

/**
 * The roving-tabindex move for the strip's keyboard model (`role="tablist"` with
 * automatic activation, per the ARIA tabs pattern): which tab index a key press
 * moves to, or null when the key is not the strip's business. Wraps at both ends, as
 * the pattern expects — a WM-style `Home`/`End` jump included. Pure, so the bar's
 * handler stays a two-line call and the arithmetic is unit-tested.
 */
export function rovingTabTarget(key: string, current: number, count: number): number | null {
  if (count === 0 || current < 0) return null
  switch (key) {
    case 'ArrowRight':
      return (current + 1) % count
    case 'ArrowLeft':
      return (current - 1 + count) % count
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}

/** The DOM id of a pane's `role="tabpanel"` element (shared by the pane and its tab). */
export function panePanelId(threadId: string): string {
  return `conversation-pane-${threadId}`
}

/**
 * The tab strip's SPLIT-VIEW gesture (V7): alt+click — the modifier a keyboard user can
 * reach — or a middle-click asks for the tab's Thread in the OTHER column instead of
 * the focused one, splitting when there is only one column. Read from the two event
 * fields that carry it, so the bar's handlers stay a one-line call and the gesture is
 * pinned by a test rather than by a click in the e2e suite.
 *
 * A plain click (button 0, no alt) is untouched: it keeps meaning "focus that column".
 */
export function opensInOtherPane(event: { altKey: boolean; button: number }): boolean {
  return event.altKey || event.button === 1
}

/** The DOM id of the tab that controls {@link panePanelId}'s panel. */
export function paneTabId(threadId: string): string {
  return `conversation-tab-${threadId}`
}

/**
 * Collapse a Thread title to one short tab line: a title is prose (`Fix the flaky
 * e2e snapshot test`) and a tab is 120px. A long title keeps its head (what names it)
 * and loses its tail, with an ellipsis so it never reads as a truncated word.
 */
export function tabTitle(title: string | null, max = 28): string {
  const flat = (title ?? '').replace(/\s+/g, ' ').trim()
  if (!flat) return UNTITLED_TAB
  if (flat.length <= max) return flat
  // Cut at a word boundary when one is close enough to the limit, else mid-word.
  const clipped = flat.slice(0, max)
  const boundary = clipped.lastIndexOf(' ')
  const head = boundary > max - 10 ? clipped.slice(0, boundary) : clipped
  return `${head.trimEnd()}…`
}

/**
 * Derive the strip. `rows` is the SELECTED Workspace's unified list (cold + live), so
 * the live filter and the selected-Thread lookup both read the same, already-deduped
 * list the sidebar shows. `panes` is that Workspace's pane slots (`workspace-threads`'
 * `panes`), which is what gives a tab its column and fixes the strip's order.
 */
export function deriveChromeTabs(args: {
  rows: readonly UnifiedThreadRow[]
  selectedThreadId: string | null
  panes?: readonly string[]
  max?: number
}): ChromeTabs {
  const { rows, selectedThreadId, panes = [], max = CHROME_MAX_TABS } = args
  const byId = new Map(rows.map((row) => [row.thread.id, row]))
  const slotOf = new Map(panes.map((threadId, slot) => [threadId, slot]))
  const open = rows.filter((row) => row.live)

  // 1. The visible columns, in LEFT-TO-RIGHT order — they lead the strip, so a pane
  //    can never be hidden by the tab cap or pushed out by a newer session.
  const paneRows: UnifiedThreadRow[] = []
  for (const threadId of panes) {
    const row = byId.get(threadId)
    if (row && !paneRows.includes(row)) paneRows.push(row)
  }
  const paneIds = new Set(paneRows.map((row) => row.thread.id))

  // 2. The rest of the open Threads, in the unified list's own order (unchanged).
  const rest = open.filter((row) => !paneIds.has(row.thread.id))

  // 3. A cold SELECTED Thread (replayed from disk) still belongs in the strip: it is
  //    the conversation on screen. It leads, as it did before panes existed.
  const coldSelected =
    selectedThreadId && !paneIds.has(selectedThreadId) && !rest.some((row) => row.thread.id === selectedThreadId)
      ? rows.find((row) => row.thread.id === selectedThreadId)
      : undefined

  const ordered = coldSelected ? [coldSelected, ...paneRows, ...rest] : [...paneRows, ...rest]
  const visible = ordered.slice(0, Math.max(1, max))
  return {
    tabs: visible.map((row) => ({
      threadId: row.thread.id,
      title: tabTitle(row.thread.title),
      live: row.live,
      streaming: row.streaming,
      needsAttention: row.needsAttention,
      active: row.thread.id === selectedThreadId,
      pane: slotOf.get(row.thread.id) ?? null,
    })),
    overflow: Math.max(0, ordered.length - visible.length),
  }
}
