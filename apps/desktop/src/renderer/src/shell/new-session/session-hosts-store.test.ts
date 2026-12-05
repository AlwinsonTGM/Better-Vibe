import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SshHostRecord } from '../../../../shared/ipc'
import {
  addHost,
  getHostsState,
  loadHosts,
  parseEnvLines,
  removeHost,
  resetSessionHostsForTest,
  selectHost,
  setRemoteDir,
} from './session-hosts-store'

/**
 * The session stage's host store (docs/specs/session-stage.md, phase 2). It holds no React
 * state — the chip and App read the same module — so the behaviors worth pinning are the
 * SELECTION's invariants: what happens when the chosen host disappears, and that a remote
 * choice never leaks into a local one.
 *
 * `window.api` is faked at the seam the store uses (`globalThis.window`), because the real
 * bridge only exists inside Electron.
 */

const HOST: SshHostRecord = { id: 'host-1', label: 'Termux', sshAlias: 'termux', addedAt: 1 }

function fakeWindow(overrides: Partial<Record<string, unknown>> = {}): {
  hostsList: ReturnType<typeof vi.fn>
  hostsAdd: ReturnType<typeof vi.fn>
  hostsRemove: ReturnType<typeof vi.fn>
  hostsProbe: ReturnType<typeof vi.fn>
} {
  const api = {
    hostsList: vi.fn().mockResolvedValue([HOST]),
    // Mirrors main's upsert-by-alias: re-adding a configured alias keeps its id, so a
    // Workspace key already pointing at that host keeps resolving.
    hostsAdd: vi.fn().mockImplementation((input: Record<string, unknown>) =>
      Promise.resolve({ id: input.sshAlias === 'termux' ? 'host-1' : 'host-2', addedAt: 2, ...input }),
    ),
    hostsRemove: vi.fn().mockResolvedValue(true),
    hostsProbe: vi.fn().mockResolvedValue({ ok: true, vibeAcpVersion: '3.2.1', error: null }),
    ...overrides,
  }
  ;(globalThis as { window?: unknown }).window = { api }
  return api as unknown as ReturnType<typeof fakeWindow>
}

afterEach(() => {
  resetSessionHostsForTest()
  delete (globalThis as { window?: unknown }).window
})

describe('parseEnvLines', () => {
  it('splits KEY=VALUE lines and drops blanks and comments', () => {
    expect(parseEnvLines('A=1\n\n# note\nB = two=three\n')).toEqual({ A: '1', B: 'two=three' })
  })

  it('returns undefined when nothing usable is left', () => {
    expect(parseEnvLines('')).toBeUndefined()
    expect(parseEnvLines('   \n# only a comment\nnot-an-assignment\n')).toBeUndefined()
  })
})

describe('selection', () => {
  it('starts local with a ~ remote dir', () => {
    const state = getHostsState()
    expect(state.selection).toEqual({ kind: 'local' })
    expect(state.remoteDir).toBe('~')
  })

  it('remembers an ssh pick and the typed remote dir', () => {
    selectHost({ kind: 'ssh', hostId: 'host-1' })
    setRemoteDir('~/proj')
    expect(getHostsState().selection).toEqual({ kind: 'ssh', hostId: 'host-1' })
    expect(getHostsState().remoteDir).toBe('~/proj')
  })

  it('falls back to Local when the selected host is gone from the list', async () => {
    fakeWindow()
    selectHost({ kind: 'ssh', hostId: 'host-1' })
    await loadHosts()
    expect(getHostsState().selection).toEqual({ kind: 'ssh', hostId: 'host-1' })

    // The host disappears (removed in another window) — the stage must not point at nothing.
    fakeWindow({ hostsList: vi.fn().mockResolvedValue([]) })
    resetSessionHostsForTest()
    selectHost({ kind: 'ssh', hostId: 'host-1' })
    await loadHosts()
    expect(getHostsState().selection).toEqual({ kind: 'local' })
  })

  it('stays local when the list cannot be read', async () => {
    fakeWindow({ hostsList: vi.fn().mockRejectedValue(new Error('ipc down')) })
    await loadHosts()
    expect(getHostsState().hosts).toEqual([])
    expect(getHostsState().selection).toEqual({ kind: 'local' })
  })
})

describe('addHost / removeHost', () => {
  it('adds the host, lists it, and selects it (the one they just configured)', async () => {
    fakeWindow()
    const added = await addHost({ label: 'Pi', sshAlias: 'pi' })
    expect(added.id).toBe('host-2')
    expect(getHostsState().hosts.map((host) => host.id)).toEqual(['host-2'])
    expect(getHostsState().selection).toEqual({ kind: 'ssh', hostId: 'host-2' })
  })

  it('replaces a host in place when the store upserted it (same id)', async () => {
    fakeWindow()
    await loadHosts()
    await addHost({ label: 'Phone', sshAlias: 'termux' })
    expect(getHostsState().hosts).toHaveLength(1)
    expect(getHostsState().hosts[0].label).toBe('Phone')
  })

  it('drops the removed host and falls back to Local when it was selected', async () => {
    fakeWindow()
    await loadHosts()
    selectHost({ kind: 'ssh', hostId: 'host-1' })
    expect(await removeHost('host-1')).toBe(true)
    expect(getHostsState().hosts).toEqual([])
    expect(getHostsState().selection).toEqual({ kind: 'local' })
  })

  it('leaves the selection alone when nothing was removed', async () => {
    fakeWindow({ hostsRemove: vi.fn().mockResolvedValue(false) })
    await loadHosts()
    selectHost({ kind: 'ssh', hostId: 'host-1' })
    expect(await removeHost('host-1')).toBe(false)
    expect(getHostsState().selection).toEqual({ kind: 'ssh', hostId: 'host-1' })
  })
})
