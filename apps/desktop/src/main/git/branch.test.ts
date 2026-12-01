import { describe, it, expect } from 'vitest'
import { readGitBranch } from './branch'
import type { GitRun } from './run'

/**
 * The chrome bar's branch read (v2, V1). Verified over an injected `GitRun`: the ARGS
 * (which refs are asked for), the mapping to the chip's payload, and — the part that
 * matters most — that every non-repo / detached / broken shape degrades to
 * `branch: null` instead of throwing into IPC.
 */

function fakeRun(responses: { stdout?: string; stderr?: string; code: number }[]): {
  run: GitRun
  seen: string[][]
} {
  const seen: string[][] = []
  let i = 0
  const run: GitRun = (args) => {
    seen.push(args)
    const r = responses[i++] ?? { code: 0 }
    return Promise.resolve({ stdout: r.stdout ?? '', stderr: r.stderr ?? '', code: r.code })
  }
  return { run, seen }
}

describe('readGitBranch', () => {
  it('reads the branch and its upstream', async () => {
    const { run, seen } = fakeRun([
      { stdout: 'feature/prism-v1\n', code: 0 },
      { stdout: 'origin/master\n', code: 0 },
    ])
    await expect(readGitBranch('/repo', run)).resolves.toEqual({
      branch: 'feature/prism-v1',
      upstream: 'origin/master',
      error: null,
    })
    expect(seen).toEqual([
      ['rev-parse', '--abbrev-ref', 'HEAD'],
      ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}'],
    ])
  })

  it('keeps the branch and drops the arrow when the branch has no upstream', async () => {
    const { run } = fakeRun([
      { stdout: 'wip\n', code: 0 },
      { stderr: 'fatal: no upstream configured for branch \'wip\'\n', code: 128 },
    ])
    await expect(readGitBranch('/repo', run)).resolves.toEqual({
      branch: 'wip',
      upstream: null,
      error: null,
    })
  })

  it('reports NOT A REPO with git\'s own reason and no branch (the chip hides)', async () => {
    const { run } = fakeRun([
      { stderr: 'fatal: not a git repository (or any of the parent directories): .git\n', code: 128 },
    ])
    const result = await readGitBranch('/not-a-repo', run)
    expect(result.branch).toBeNull()
    expect(result.error).toContain('not a git repository')
  })

  it('shows a detached HEAD as its short commit id, with no upstream', async () => {
    const { run, seen } = fakeRun([
      { stdout: 'HEAD\n', code: 0 },
      { stdout: '3bf53a9\n', code: 0 },
    ])
    await expect(readGitBranch('/repo', run)).resolves.toEqual({
      branch: '3bf53a9',
      upstream: null,
      error: null,
    })
    expect(seen[1]).toEqual(['rev-parse', '--short', 'HEAD'])
  })

  it('reports a detached HEAD it cannot resolve, rather than an empty branch', async () => {
    const { run } = fakeRun([
      { stdout: 'HEAD\n', code: 0 },
      { stderr: 'fatal: bad revision\n', code: 128 },
    ])
    await expect(readGitBranch('/repo', run)).resolves.toEqual({
      branch: null,
      upstream: null,
      error: 'detached HEAD',
    })
  })

  it('treats an empty answer as no branch', async () => {
    const { run } = fakeRun([{ stdout: '\n', code: 0 }])
    await expect(readGitBranch('/repo', run)).resolves.toEqual({
      branch: null,
      upstream: null,
      error: 'no current branch',
    })
  })

  it('never throws out of a rejecting runner', async () => {
    const run: GitRun = () => Promise.reject(new Error('spawn git ENOENT'))
    await expect(readGitBranch('/repo', run)).resolves.toEqual({
      branch: null,
      upstream: null,
      error: 'spawn git ENOENT',
    })
  })
})
