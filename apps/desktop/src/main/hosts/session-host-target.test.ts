import { describe, expect, it } from 'vitest'
import type { SshHostRecord } from '../../shared/ipc'
import { remoteWorkspaceDisplayName, resolveSessionHostTarget } from './session-host-target'

/**
 * The `startThread` → connect-target decision (docs/specs/session-stage.md, phase 2).
 * These are the branches a user can actually reach — a local request (the unchanged
 * path), a remote one, and the two ways a remote request is wrong — so this file is where
 * "the local behavior is byte-for-byte unchanged" is pinned.
 */

const HOST: SshHostRecord = { id: 'host-1', label: 'Termux', sshAlias: 'termux', addedAt: 1 }

function lookup(hosts: SshHostRecord[]): (id: string) => SshHostRecord | null {
  return (id) => hosts.find((host) => host.id === id) ?? null
}

describe('resolveSessionHostTarget', () => {
  it('passes a local request through untouched (absent or explicit local)', () => {
    const withLookup = lookup([HOST])
    expect(resolveSessionHostTarget({ workspaceDir: '/local/w' }, withLookup)).toEqual({
      ok: true,
      workspaceKey: '/local/w',
      sessionHost: { kind: 'local' },
    })
    expect(
      resolveSessionHostTarget({ workspaceDir: '/local/w', sessionHost: { kind: 'local' } }, withLookup),
    ).toEqual({ ok: true, workspaceKey: '/local/w', sessionHost: { kind: 'local' } })
  })

  it('composes the ssh:// key for a remote request and carries the REMOTE dir', () => {
    const target = resolveSessionHostTarget(
      { workspaceDir: '~/work', sessionHost: { kind: 'ssh', hostId: 'host-1' } },
      lookup([HOST]),
    )
    expect(target).toEqual({
      ok: true,
      workspaceKey: 'ssh://host-1/~/work',
      sessionHost: { kind: 'ssh', host: HOST, remoteDir: '~/work' },
    })
  })

  it('trims the remote dir before it reaches the transport', () => {
    const target = resolveSessionHostTarget(
      { workspaceDir: ' /home/u/work ', sessionHost: { kind: 'ssh', hostId: 'host-1' } },
      lookup([HOST]),
    )
    expect(target.ok && target.sessionHost.kind === 'ssh' && target.sessionHost.remoteDir).toBe(
      '/home/u/work',
    )
  })

  it('refuses a host that is no longer configured, naming the fix', () => {
    const target = resolveSessionHostTarget(
      { workspaceDir: '~/work', sessionHost: { kind: 'ssh', hostId: 'gone' } },
      lookup([HOST]),
    )
    expect(target.ok).toBe(false)
    expect(target.ok === false && target.error).toMatch(/no longer configured/)
  })

  it('refuses an empty remote dir instead of composing a half key', () => {
    const target = resolveSessionHostTarget(
      { workspaceDir: '   ', sessionHost: { kind: 'ssh', hostId: 'host-1' } },
      lookup([HOST]),
    )
    expect(target.ok).toBe(false)
    expect(target.ok === false && target.error).toMatch(/remote directory/)
  })
})

describe('remoteWorkspaceDisplayName', () => {
  it('names a remote Workspace by the last POSIX segment', () => {
    expect(remoteWorkspaceDisplayName('/home/u/work')).toBe('work')
    expect(remoteWorkspaceDisplayName('~/work')).toBe('work')
    expect(remoteWorkspaceDisplayName('~/work/')).toBe('work')
  })

  it('falls back to ~ for a home or root directory', () => {
    expect(remoteWorkspaceDisplayName('~')).toBe('~')
    expect(remoteWorkspaceDisplayName('/')).toBe('~')
  })
})
