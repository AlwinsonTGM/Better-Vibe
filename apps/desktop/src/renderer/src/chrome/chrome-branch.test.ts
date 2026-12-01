import { describe, it, expect } from 'vitest'
import { branchLabel, resolveBranchChip, upstreamLabel } from './chrome-branch'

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
