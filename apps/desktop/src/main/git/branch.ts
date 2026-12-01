import type { ChromeBranchResult } from '../../shared/ipc'
import { defaultGitRun, type GitRun } from './run'

/**
 * Read a Workspace's current branch + upstream for the chrome bar's branch chip (v2,
 * V1). The chip is decorative chrome, not a git panel, so this is deliberately cheaper
 * than `readGitStatus`: two `rev-parse` calls and no working-tree walk — a status read
 * costs four commands and a porcelain parse, which is the wrong price for a 12px label.
 *
 * Degrades instead of throwing, exactly like the status reader: a Workspace that is not
 * a repo, has no git on PATH, or no longer exists on disk resolves `branch: null`, and
 * the chip hides. A DETACHED HEAD has no branch name, so it reports the short commit id
 * (what `git status` would call "HEAD detached at …") rather than lying about a branch.
 */
export async function readGitBranch(
  cwd: string,
  run: GitRun = defaultGitRun,
): Promise<ChromeBranchResult> {
  try {
    const head = await run(['rev-parse', '--abbrev-ref', 'HEAD'], cwd)
    if (head.code !== 0) {
      return { branch: null, upstream: null, error: failureReason(head) }
    }
    const name = head.stdout.trim()
    if (name === 'HEAD') {
      const short = await run(['rev-parse', '--short', 'HEAD'], cwd)
      const sha = short.code === 0 ? short.stdout.trim() : ''
      return { branch: sha || null, upstream: null, error: sha ? null : 'detached HEAD' }
    }
    if (!name) return { branch: null, upstream: null, error: 'no current branch' }
    // No upstream configured is the normal case for a fresh local branch, so it is NOT
    // an error — the chip just drops its `→ <upstream>` half.
    const upstream = await run(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}'], cwd)
    return {
      branch: name,
      upstream: upstream.code === 0 ? upstream.stdout.trim() || null : null,
      error: null,
    }
  } catch (err) {
    return { branch: null, upstream: null, error: err instanceof Error ? err.message : String(err) }
  }
}

/** git's own reason for a failed read (prefer stderr, then stdout), else a generic one. */
function failureReason(res: { stdout: string; stderr?: string }): string {
  return (res.stderr ?? '').trim() || res.stdout.trim() || 'not a git repository'
}
