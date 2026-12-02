import { useEffect, useState } from 'react'
import type { ChromeBranchResult } from '../../../shared/ipc'
import { branchIdentity } from './chrome-branch'

/**
 * The branch chip's data (v2, V1; live since V7): which branch the selected Workspace
 * has checked out, and where it tracks to.
 *
 * The chip used to read this ONCE per Workspace directory, which meant an in-app
 * checkout (the Changes panel's branch menu, the agent's own `git switch`) left it
 * printing the branch the user had just left. It now FOLLOWS THE GIT-STATUS STREAM the
 * Changes panel already subscribes to (`git:status`, ADR-0008): every push carries the
 * Workspace's live branch + upstream, and the chip re-reads through `readGitBranch`
 * whenever the pair a push reports differs from the one it last applied. So a branch
 * change lands on the next push — a checkout, a turn end, the background fetch — while
 * a file save (or the fetch's ahead/behind tick) costs nothing, because
 * {@link branchIdentity} ignores everything the chip does not print.
 *
 * Re-reading instead of printing the push's own payload is deliberate: a status reports
 * a DETACHED head as `branch: null`, while `readGitBranch` reports the short commit id
 * the chip has always shown. One reader, one shape, and the stream is only the trigger.
 *
 * ALIVE discipline — the chip must never print one project's branch on another's bar:
 * a read carries the directory it was started for and is stored beside it, an answer
 * for a directory the user already left is dropped by the `alive` flag, and the value
 * is only returned when it belongs to the CURRENT directory. A Workspace switch shows
 * nothing (never the previous project's branch) until its own answer lands.
 *
 * Subscribing also makes the chip a second, legitimate holder of the stream: main
 * ref-counts per directory, so this adds no second watcher or fetch — it is what keeps
 * the one alive for the selected Workspace, exactly the "subscribe on select,
 * unsubscribe on switch-away" bound of ADR-0008.
 *
 * `null` = nothing read yet (the chip renders nothing rather than a placeholder strip
 * that would shift the pill beside it).
 */
export function useGitBranch(workspaceDir: string | null): ChromeBranchResult | null {
  // The read result and the directory it was READ for. Keeping them together is what
  // makes cross-project leakage structurally impossible: a render for another directory
  // simply has no value to show, without waiting for an effect to clear it.
  const [held, setHeld] = useState<{ workspaceDir: string; result: ChromeBranchResult } | null>(null)

  // The first read, per directory: the chip has an answer before any status push lands,
  // and a Workspace whose stream could not be subscribed still shows its branch.
  useEffect(() => {
    const api = window.api
    if (!workspaceDir || !api?.gitBranch) return
    let alive = true
    void api
      .gitBranch({ workspaceDir })
      .then((next) => {
        if (alive) setHeld({ workspaceDir, result: next })
      })
      .catch((err: unknown) => {
        if (alive) setHeld({ workspaceDir, result: readFailure(err) })
      })
    return () => {
      alive = false
    }
  }, [workspaceDir])

  // Follow the stream. The subscription is keyed on the directory alone — the same
  // branch read is shared by every Thread of a Workspace — and its teardown drops the
  // listener AND the hold, so switching away tears the watcher down (or hands it to the
  // Changes panel, which holds its own) instead of leaking one per visit.
  useEffect(() => {
    const api = window.api
    if (!workspaceDir || !api?.onGitStatus) return
    let alive = true
    // The identity the held result was read for. Seeded with the first push, so mount
    // costs exactly one extra read (a cheap two-command `rev-parse`, no worktree walk)
    // and every push after it is free unless the branch pair actually moved.
    let identity: string | null = null
    const off = api.onGitStatus((event) => {
      if (!alive || event.workspaceDir !== workspaceDir) return
      const next = branchIdentity(event.status)
      if (next === identity) return
      identity = next
      void api
        .gitBranch({ workspaceDir })
        .then((result) => {
          if (alive) setHeld({ workspaceDir, result })
        })
        .catch((err: unknown) => {
          if (alive) setHeld({ workspaceDir, result: readFailure(err) })
        })
    })
    void api.gitSubscribeStatus({ workspaceDir })
    return () => {
      alive = false
      off()
      void api.gitUnsubscribeStatus({ workspaceDir })
    }
  }, [workspaceDir])

  return held && held.workspaceDir === workspaceDir ? held.result : null
}

/** The chip's payload for a read that threw: hidden, with the reason in its title. */
function readFailure(err: unknown): ChromeBranchResult {
  return { branch: null, upstream: null, error: err instanceof Error ? err.message : String(err) }
}
