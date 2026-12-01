import type { UnifiedThreadRow } from '../shell/unified-threads'

/**
 * The chrome bar's tab strip (v2, V1) — the ONE pure decision about which Threads are
 * "open" and which one is showing.
 *
 * The app has no tab model of its own: a Thread list is a Workspace's whole history,
 * which is the wrong thing to put in a 44px strip (a project with 200 threads would
 * push the window controls off screen). So the strip shows the OPEN ones — the Threads
 * hosted on this session's warm agent (`row.live`) — most-recent first as the unified
 * list already orders them, plus the SELECTED Thread when it is not live (a cold
 * Thread replayed from disk is still the tab you are looking at, and a strip without
 * it would hide the active conversation).
 *
 * Everything past `max` collapses into a `+N` count, so the strip's width is bounded by
 * the model and not by the Workspace's history.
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
}

export interface ChromeTabs {
  tabs: ChromeTab[]
  /** How many open Threads did not fit in the strip (0 = everything is shown). */
  overflow: number
}

/** The placeholder title for a Thread the agent has not named yet. */
export const UNTITLED_TAB = 'New chat'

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
 * list the sidebar shows.
 */
export function deriveChromeTabs(args: {
  rows: readonly UnifiedThreadRow[]
  selectedThreadId: string | null
  max?: number
}): ChromeTabs {
  const { rows, selectedThreadId, max = CHROME_MAX_TABS } = args
  const open = rows.filter((row) => row.live)
  const selected =
    selectedThreadId && !open.some((row) => row.thread.id === selectedThreadId)
      ? rows.find((row) => row.thread.id === selectedThreadId)
      : undefined
  // The selected Thread leads: if it is cold it belongs to the strip, and it should sit
  // where the user is looking rather than after every live tab.
  const ordered = selected ? [selected, ...open] : open
  const visible = ordered.slice(0, Math.max(1, max))
  return {
    tabs: visible.map((row) => ({
      threadId: row.thread.id,
      title: tabTitle(row.thread.title),
      live: row.live,
      streaming: row.streaming,
      needsAttention: row.needsAttention,
      active: row.thread.id === selectedThreadId,
    })),
    overflow: Math.max(0, ordered.length - visible.length),
  }
}
