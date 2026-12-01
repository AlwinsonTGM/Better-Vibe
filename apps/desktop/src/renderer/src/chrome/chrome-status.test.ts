import { describe, it, expect } from 'vitest'
import { resolveChromeStatus } from './chrome-status'
import type { UnifiedThreadRow } from '../shell/unified-threads'

/**
 * The chrome bar's status pill (v2, V1) — the app's connection state in the reference's
 * "Local" shape. The tests pin the precedence (attention outranks working outranks
 * plain connected), that a missing selection or a cold Workspace says so, and that the
 * per-Thread flags can sharpen the Workspace roll-up.
 */

const NO_FLAGS = {}

function row(flags: { needsAttention?: boolean; streaming?: boolean } = {}): UnifiedThreadRow {
  return {
    thread: {
      id: 't',
      workspaceId: 'ws-1',
      sessionId: null,
      title: 'Thread',
      createdAt: 0,
      lastActiveAt: 0,
    },
    live: true,
    streaming: flags.streaming ?? false,
    needsAttention: flags.needsAttention ?? false,
  }
}

describe('resolveChromeStatus', () => {
  it('says so when no project is selected', () => {
    expect(resolveChromeStatus({ selectedWorkspaceId: null, workspaceFlags: NO_FLAGS, rows: [] })).toMatchObject(
      { tone: 'empty', label: 'No project' },
    )
  })

  it('is offline for a selected Workspace whose agent is not warm', () => {
    expect(
      resolveChromeStatus({ selectedWorkspaceId: 'ws-1', workspaceFlags: NO_FLAGS, rows: [] }),
    ).toMatchObject({ tone: 'offline', label: 'Idle' })
  })

  it('reads Local for a connected, idle Workspace — the reference pill', () => {
    const status = resolveChromeStatus({
      selectedWorkspaceId: 'ws-1',
      workspaceFlags: { 'ws-1': { streaming: false, needsAttention: false } },
      rows: [],
    })
    expect(status).toMatchObject({ tone: 'local', label: 'Local' })
    expect(status.detail).toContain('Connected')
  })

  it('reads Working while a turn runs', () => {
    expect(
      resolveChromeStatus({
        selectedWorkspaceId: 'ws-1',
        workspaceFlags: { 'ws-1': { streaming: true, needsAttention: false } },
        rows: [],
      }),
    ).toMatchObject({ tone: 'working', label: 'Working' })
  })

  it('puts a pending permission request above a running turn (the turn is BLOCKED, not busy)', () => {
    expect(
      resolveChromeStatus({
        selectedWorkspaceId: 'ws-1',
        workspaceFlags: { 'ws-1': { streaming: true, needsAttention: true } },
        rows: [],
      }),
    ).toMatchObject({ tone: 'attention', label: 'Needs you' })
  })

  it('takes the sharper per-Thread flags when the Workspace roll-up is quiet', () => {
    expect(
      resolveChromeStatus({
        selectedWorkspaceId: 'ws-1',
        workspaceFlags: { 'ws-1': { streaming: false, needsAttention: false } },
        rows: [row({ needsAttention: true })],
      }),
    ).toMatchObject({ tone: 'attention' })
    expect(
      resolveChromeStatus({
        selectedWorkspaceId: 'ws-1',
        workspaceFlags: { 'ws-1': { streaming: false, needsAttention: false } },
        rows: [row({ streaming: true })],
      }),
    ).toMatchObject({ tone: 'working' })
  })

  it('ignores another Workspace\'s flags — the pill describes the one on screen', () => {
    expect(
      resolveChromeStatus({
        selectedWorkspaceId: 'ws-1',
        workspaceFlags: { 'ws-2': { streaming: true, needsAttention: true } },
        rows: [],
      }),
    ).toMatchObject({ tone: 'offline' })
  })
})
