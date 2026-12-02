import type { ChromeBranchResult, GitStatus } from '../../../shared/ipc'

/**
 * The chrome bar's git branch chip (v2, V1): pure display shaping for the branch main
 * reads (`readGitBranch` in `main/git/branch.ts`). The reference chip reads
 * `feature/prism-v1 → master` — the checked-out branch, then its upstream — which is
 * the one pair of refs a person needs to answer "what am I about to commit onto, and
 * where does it go".
 */

/** A branch name is long (`feat/prism-v2-chrome-bar`); the chip keeps its TAIL, which is the part that differs. */
export function branchLabel(name: string, max = 26): string {
  const trimmed = name.trim()
  if (trimmed.length <= max) return trimmed
  return `…${trimmed.slice(trimmed.length - (max - 1))}`
}

/**
 * The upstream's display name: `refs/remotes/origin/master` and `origin/master` both
 * render as `master`, because the remote is already implied by the arrow. `@push` /
 * other exotic symbolic names keep their text.
 */
export function upstreamLabel(upstream: string | null): string | null {
  if (!upstream) return null
  const ref = upstream.replace(/^refs\/remotes\//, '').replace(/^refs\/heads\//, '')
  const slash = ref.indexOf('/')
  return slash >= 0 ? ref.slice(slash + 1) : ref
}

/**
 * What the chip actually depends on in a `git:status` push: whether the directory is a
 * repo at all, and the branch → upstream pair the chip prints. Everything else a status
 * carries (every changed file, the ahead/behind counts a background fetch refreshes)
 * leaves this UNCHANGED, which is what keeps a file save from spending two `rev-parse`
 * calls on a 12px label while still making an in-app checkout (which changes HEAD and
 * pushes a status) refresh it.
 *
 * A detached HEAD has no name here — `GitStatus.branch` is null for it, while
 * `readGitBranch` reports the short commit id — so `'HEAD'` stands in: the identity
 * still changes when the console moves to or away from a detached HEAD, and the hook
 * re-reads through the one reader that can name it.
 *
 * Null means "nothing to compare against yet" (no status seen since the chip mounted).
 */
export function branchIdentity(status: GitStatus | null): string | null {
  if (!status) return null
  if (!status.isRepo) return 'no-repo'
  return `${status.branch ?? 'HEAD'}>${status.upstream ?? ''}`
}

export interface ChromeBranchChip {
  /** The branch text, or null when the chip should not render at all. */
  branch: string | null
  /** The upstream's short name, when the branch tracks one. */
  upstream: string | null
  /** Hover/aria text — why the chip is missing when `branch` is null. */
  detail: string
}

/**
 * Resolve the chip's contents. Everything non-branch-shaped collapses to
 * `branch: null` (the chip hides) with a `detail` explaining itself: an empty answer,
 * a Workspace that is not a repo, a directory that no longer exists, no git on PATH.
 * Git's own reason wins when it gave one, so a broken repo reads as such instead of
 * as "no branch".
 */
export function resolveBranchChip(result: ChromeBranchResult | null): ChromeBranchChip {
  if (!result) return { branch: null, upstream: null, detail: 'Reading branch…' }
  const name = result.branch?.trim()
  if (!name) {
    return {
      branch: null,
      upstream: null,
      detail: result.error?.trim() || 'This workspace is not a git repository',
    }
  }
  const upstream = upstreamLabel(result.upstream)
  return {
    branch: branchLabel(name),
    upstream: upstream ? branchLabel(upstream, 18) : null,
    detail: upstream
      ? `Branch ${name} tracking ${result.upstream}`
      : `Branch ${name} (no upstream configured)`,
  }
}
