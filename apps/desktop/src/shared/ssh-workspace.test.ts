import { describe, expect, it } from 'vitest'
import { isSshWorkspaceDir, parseSshWorkspaceDir, sshWorkspaceDir } from './ssh-workspace'

/**
 * The synthetic SSH Workspace key (docs/specs/session-stage.md, phase 2). The
 * contract these tests pin is ROUND-TRIP: the key is the only place a remote
 * Workspace's host + directory are recorded, so anything it can encode it must
 * decode back unchanged — a mismatch would silently re-point a Workspace at a
 * different directory on the next launch.
 */
describe('sshWorkspaceDir', () => {
  it('encodes an absolute remote dir without doubling the separator', () => {
    expect(sshWorkspaceDir('h1', '/home/u/work')).toBe('ssh://h1/home/u/work')
  })

  it('encodes a ~-relative remote dir so the host id stays one segment', () => {
    expect(sshWorkspaceDir('h1', '~/work')).toBe('ssh://h1/~/work')
    expect(sshWorkspaceDir('h1', '~')).toBe('ssh://h1/~')
  })

  it('treats a bare relative dir as absolute-ish rather than losing it', () => {
    expect(sshWorkspaceDir('h1', 'work')).toBe('ssh://h1/work')
  })

  it('refuses an empty dir, an empty host and a nested key', () => {
    expect(sshWorkspaceDir('h1', '   ')).toBeNull()
    expect(sshWorkspaceDir('', '/work')).toBeNull()
    expect(sshWorkspaceDir('h1', 'ssh://h2/work')).toBeNull()
  })
})

describe('parseSshWorkspaceDir', () => {
  it('returns null for a local Workspace path', () => {
    expect(parseSshWorkspaceDir('/home/u/work')).toBeNull()
    expect(parseSshWorkspaceDir('C:\\work')).toBeNull()
  })

  it('round-trips every shape sshWorkspaceDir produces', () => {
    for (const remoteDir of ['/home/u/work', '~/work', '~', '/']) {
      const key = sshWorkspaceDir('abc-123', remoteDir)
      expect(key).not.toBeNull()
      expect(parseSshWorkspaceDir(key as string)).toEqual({ hostId: 'abc-123', remoteDir })
    }
  })

  it('rejects a key with no host segment or no dir', () => {
    expect(parseSshWorkspaceDir('ssh://')).toBeNull()
    expect(parseSshWorkspaceDir('ssh://h1')).toBeNull()
  })
})

describe('isSshWorkspaceDir', () => {
  it('only claims the ssh:// scheme', () => {
    expect(isSshWorkspaceDir('ssh://h1/~/work')).toBe(true)
    expect(isSshWorkspaceDir('/home/u/work')).toBe(false)
    // A Windows path can legitimately start with "ssh:" — it must not be claimed.
    expect(isSshWorkspaceDir('ssh:\\work')).toBe(false)
  })
})
