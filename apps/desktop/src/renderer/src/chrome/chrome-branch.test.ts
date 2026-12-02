import { describe, it, expect } from 'vitest'
import type { GitStatus } from '../../../shared/ipc'
import { branchIdentity, branchLabel, resolveBranchChip, upstreamLabel } from './chrome-branch'

/**
 * The chrome bar's git branch chip (v2, V1). The tests pin what the chip SHOWS for the
 * shapes main can answer with — including every shape that must HIDE the chip rather
 * than render an empty pill (not a repo, no git, detached, a vanished directory).
 */

describe('upstreamLabel', () => {
  it('drops the remote name, keeping the branch path', () => {
    expect(upstreamLabel('origin/master')).toBe('master')
    expect(upstreamLabel('origin/feature/prism-v1')).toBe('feature/prism-v1')
  })

  it('accepts a fully-qualified ref', () => {
    expect(upstreamLabel('refs/remotes/origin/main')).toBe('main')
    expect(upstreamLabel('refs/heads/main')).toBe('main')
  })

  it('keeps a local ref with no remote segment', () => {
    expect(upstreamLabel('main')).toBe('main')
  })

  it('is null for a branch with no upstream', () => {
    expect(upstreamLabel(null)).toBeNull()
    expect(upstreamLabel('')).toBeNull()
  })
})

describe('branchLabel', () => {
  it('keeps a short branch verbatim', () => {
    expect(branchLabel('master')).toBe('master')
  })

  it('keeps the TAIL of a long branch — the part that differs', () => {
    const long = 'feature/prism-v2-custom-chrome-bar'
    const label = branchLabel(long)
    expect(label.startsWith('…')).toBe(true)
    expect(label.endsWith('chrome-bar')).toBe(true)
    expect(label).toHaveLength(26)
  })
})

describe('resolveBranchChip', () => {
  it('renders nothing (and explains no read yet) before main answers', () => {
    expect(resolveBranchChip(null)).toMatchObject({ branch: null, upstream: null })
  })

  it('shows the branch and its upstream for a tracking branch', () => {
    const chip = resolveBranchChip({ branch: 'feature/prism-v1', upstream: 'origin/master', error: null })
    expect(chip).toMatchObject({ branch: 'feature/prism-v1', upstream: 'master' })
    expect(chip.detail).toBe('Branch feature/prism-v1 tracking origin/master')
  })

  it('keeps the branch when there is no upstream, and says so', () => {
    const chip = resolveBranchChip({ branch: 'wip', upstream: null, error: null })
    expect(chip).toMatchObject({ branch: 'wip', upstream: null })
    expect(chip.detail).toContain('no upstream')
  })

  it('hides the chip outside a repo, surfacing git\'s own reason', () => {
    const chip = resolveBranchChip({
      branch: null,
      upstream: null,
      error: 'fatal: not a git repository (or any of the parent directories): .git',
    })
    expect(chip.branch).toBeNull()
    expect(chip.detail).toContain('not a git repository')
  })

  it('has a human fallback when git returned no branch and no reason', () => {
    expect(resolveBranchChip({ branch: null, upstream: null, error: null }).detail).toContain(
      'not a git repository',
    )
  })

  it('shows a detached HEAD as the short commit id it reported', () => {
    const chip = resolveBranchChip({ branch: '3bf53a9', upstream: null, error: null })
    expect(chip).toMatchObject({ branch: '3bf53a9', upstream: null })
  })
})

describe('branchIdentity', () => {
  /** A repo status with just the fields the chip prints set. */
  function status(overrides: Partial<GitStatus> = {}): GitStatus {
    return {
      isRepo: true,
      branch: 'feature/prism-v2',
      upstream: 'origin/master',
      ahead: 0,
      behind: 0,
      files: [],
      ...overrides,
    }
  }

  it('is null before any status has been seen', () => {
    expect(branchIdentity(null)).toBeNull()
  })

  it('changes when the branch changes — the in-app checkout case', () => {
    const before = branchIdentity(status())
    const after = branchIdentity(status({ branch: 'v3-chrome' }))
    expect(after).not.toBe(before)
  })

  it('changes when the upstream changes (a branch can start or stop tracking)', () => {
    expect(branchIdentity(status({ upstream: null }))).not.toBe(branchIdentity(status()))
  })

  it('does NOT change for a file save, a count tick, or a new file list', () => {
    const changed = status({
      ahead: 3,
      behind: 2,
      files: [
        { path: 'a.ts', status: '.M', insertions: 4, deletions: 1, staged: false, untracked: false },
      ],
    })
    expect(branchIdentity(changed)).toBe(branchIdentity(status()))
  })

  it('distinguishes a detached HEAD from any branch, and from a non-repo', () => {
    const detached = branchIdentity(status({ branch: null, upstream: null }))
    expect(detached).not.toBe(branchIdentity(status()))
    expect(detached).not.toBe(branchIdentity(status({ isRepo: false })))
  })

  it('collapses every non-repo answer onto one identity', () => {
    expect(branchIdentity(status({ isRepo: false, branch: null, upstream: null }))).toBe(
      branchIdentity(status({ isRepo: false })),
    )
  })
})
