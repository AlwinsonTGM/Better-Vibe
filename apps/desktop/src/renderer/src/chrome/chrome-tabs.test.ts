import { describe, it, expect } from 'vitest'
import {
  CHROME_MAX_TABS,
  UNTITLED_TAB,
  deriveChromeTabs,
  opensInOtherPane,
  panePanelId,
  paneTabId,
  tabTitle,
} from './chrome-tabs'
import type { UnifiedThreadRow } from '../shell/unified-threads'

/**
 * The chrome bar's tab strip (v2, V1). What the tests pin: which Threads earn a tab
 * (the live/open ones, not the whole history), where the selected — possibly cold —
 * Thread lands, that the strip stays bounded, and how a prose title becomes a tab.
 */

function row(
  id: string,
  flags: { live?: boolean; streaming?: boolean; needsAttention?: boolean; title?: string | null } = {},
): UnifiedThreadRow {
  return {
    thread: {
      id,
      workspaceId: 'ws-1',
      sessionId: null,
      title: flags.title === undefined ? `Thread ${id}` : flags.title,
      createdAt: 0,
      lastActiveAt: 0,
    },
    live: flags.live ?? true,
    streaming: flags.streaming ?? false,
    needsAttention: flags.needsAttention ?? false,
  }
}

describe('deriveChromeTabs', () => {
  it('shows nothing for a Workspace with no open Threads', () => {
    expect(deriveChromeTabs({ rows: [], selectedThreadId: null })).toEqual({ tabs: [], overflow: 0 })
  })

  it('takes a tab from every LIVE row and marks the selected one active', () => {
    const { tabs, overflow } = deriveChromeTabs({
      rows: [row('a'), row('b'), row('c', { live: false })],
      selectedThreadId: 'b',
    })
    expect(tabs.map((tab) => tab.threadId)).toEqual(['a', 'b'])
    expect(tabs.map((tab) => tab.active)).toEqual([false, true])
    expect(overflow).toBe(0)
  })

  it('leads with the SELECTED Thread when it is cold — the strip always shows what is on screen', () => {
    const { tabs } = deriveChromeTabs({
      rows: [row('live-1'), row('cold', { live: false })],
      selectedThreadId: 'cold',
    })
    expect(tabs.map((tab) => tab.threadId)).toEqual(['cold', 'live-1'])
    expect(tabs[0]).toMatchObject({ active: true, live: false })
  })

  it('does not duplicate the selected Thread when it is already live', () => {
    const { tabs } = deriveChromeTabs({ rows: [row('a'), row('b')], selectedThreadId: 'b' })
    expect(tabs.map((tab) => tab.threadId)).toEqual(['a', 'b'])
  })

  it('carries the per-Thread live flags onto the tab', () => {
    const { tabs } = deriveChromeTabs({
      rows: [row('a', { streaming: true }), row('b', { needsAttention: true })],
      selectedThreadId: null,
    })
    expect(tabs[0]).toMatchObject({ streaming: true, needsAttention: false })
    expect(tabs[1]).toMatchObject({ streaming: false, needsAttention: true })
  })

  it('folds everything past the cap into an overflow COUNT', () => {
    const rows = Array.from({ length: CHROME_MAX_TABS + 3 }, (_, i) => row(`t${i}`))
    const { tabs, overflow } = deriveChromeTabs({ rows, selectedThreadId: null })
    expect(tabs).toHaveLength(CHROME_MAX_TABS)
    expect(overflow).toBe(3)
  })

  it('keeps at least one tab even when asked for zero', () => {
    const { tabs, overflow } = deriveChromeTabs({
      rows: [row('a'), row('b')],
      selectedThreadId: null,
      max: 0,
    })
    expect(tabs.map((tab) => tab.threadId)).toEqual(['a'])
    expect(overflow).toBe(1)
  })

  it('has no active tab when the selection belongs to another Workspace', () => {
    const { tabs } = deriveChromeTabs({ rows: [row('a')], selectedThreadId: 'elsewhere' })
    expect(tabs.map((tab) => tab.active)).toEqual([false])
  })
})

describe('deriveChromeTabs — pane slots (V6)', () => {
  it('orders the strip by PANE SLOT, left to right, whatever the selection is', () => {
    const { tabs } = deriveChromeTabs({
      rows: [row('c'), row('a'), row('b')],
      selectedThreadId: 'b',
      panes: ['a', 'b'],
    })
    expect(tabs.map((tab) => tab.threadId)).toEqual(['a', 'b', 'c'])
    expect(tabs.map((tab) => tab.pane)).toEqual([0, 1, null])
  })

  it('gives every open Thread a tab but only paned ones a slot', () => {
    const { tabs } = deriveChromeTabs({
      rows: [row('a'), row('b'), row('tab-only')],
      selectedThreadId: 'a',
      panes: ['a', 'b'],
    })
    expect(tabs.map((tab) => [tab.threadId, tab.pane, tab.active])).toEqual([
      ['a', 0, true],
      ['b', 1, false],
      ['tab-only', null, false],
    ])
  })

  it('does not re-sort the strip when focus moves between the two panes', () => {
    const rows = [row('a'), row('b'), row('c')]
    const left = deriveChromeTabs({ rows, selectedThreadId: 'a', panes: ['a', 'b'] })
    const right = deriveChromeTabs({ rows, selectedThreadId: 'b', panes: ['a', 'b'] })
    expect(left.tabs.map((tab) => tab.threadId)).toEqual(right.tabs.map((tab) => tab.threadId))
    expect(left.tabs.map((tab) => tab.active)).toEqual([true, false, false])
    expect(right.tabs.map((tab) => tab.active)).toEqual([false, true, false])
  })

  it('keeps a pane tab visible past the cap (the columns lead the strip)', () => {
    const rows = Array.from({ length: CHROME_MAX_TABS + 2 }, (_, i) => row(`t${i}`))
    const { tabs, overflow } = deriveChromeTabs({
      rows,
      selectedThreadId: `t${CHROME_MAX_TABS + 1}`,
      panes: [`t${CHROME_MAX_TABS + 1}`],
    })
    expect(tabs[0].threadId).toBe(`t${CHROME_MAX_TABS + 1}`)
    expect(tabs[0].pane).toBe(0)
    expect(overflow).toBe(rows.length - CHROME_MAX_TABS)
  })

  it('leaves a tab-only selection with no slot (the strip only reports what is on screen)', () => {
    const { tabs } = deriveChromeTabs({
      rows: [row('a'), row('b')],
      selectedThreadId: 'a',
      panes: ['b'],
    })
    expect(tabs.map((tab) => [tab.threadId, tab.pane])).toEqual([
      ['b', 0],
      ['a', null],
    ])
  })

  it('is unchanged for a one-pane Workspace (V1 behaviour preserved)', () => {
    const { tabs } = deriveChromeTabs({
      rows: [row('a'), row('b', { live: false })],
      selectedThreadId: 'a',
      panes: ['a'],
    })
    expect(tabs.map((tab) => tab.threadId)).toEqual(['a'])
    expect(tabs[0]).toMatchObject({ pane: 0, active: true })
  })

  it('names the panel/tab id pair the same way on both sides', () => {
    expect(panePanelId('t1')).toBe('conversation-pane-t1')
    expect(paneTabId('t1')).toBe('conversation-tab-t1')
  })
})

describe('tabTitle', () => {
  it('falls back to the draft placeholder for an untitled Thread', () => {
    expect(tabTitle(null)).toBe(UNTITLED_TAB)
    expect(tabTitle('   ')).toBe(UNTITLED_TAB)
  })

  it('flattens newlines and repeated spaces', () => {
    expect(tabTitle('Fix  the\nflaky test')).toBe('Fix the flaky test')
  })

  it('keeps a short title verbatim', () => {
    expect(tabTitle('Chrome bar')).toBe('Chrome bar')
  })

  it('truncates a long title at a word boundary, with an ellipsis', () => {
    expect(tabTitle('Rework the frameless window chrome bar end to end')).toBe(
      'Rework the frameless window…',
    )
  })

  it('cuts mid-word when there is no boundary near the limit', () => {
    expect(tabTitle('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')).toBe(`${'a'.repeat(28)}…`)
  })
})

describe('opensInOtherPane', () => {
  it('is a plain click for button 0 without the alt modifier', () => {
    expect(opensInOtherPane({ altKey: false, button: 0 })).toBe(false)
  })

  it('is the split gesture for alt+click', () => {
    expect(opensInOtherPane({ altKey: true, button: 0 })).toBe(true)
  })

  it('is the split gesture for a middle-click (alt not required)', () => {
    expect(opensInOtherPane({ altKey: false, button: 1 })).toBe(true)
  })

  it('leaves the other buttons alone', () => {
    expect(opensInOtherPane({ altKey: false, button: 2 })).toBe(false)
  })
})
