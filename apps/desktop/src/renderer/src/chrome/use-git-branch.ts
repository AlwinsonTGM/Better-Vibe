import { useEffect, useState } from 'react'
import type { ChromeBranchResult } from '../../../shared/ipc'

/**
 * The branch chip's data (v2, V1): read the selected Workspace's branch from main
 * whenever the Workspace changes.
 *
 * Re-reads are keyed on the directory alone — switching between two Threads of the
 * same Workspace must not spawn git again, and a Workspace whose agent is still cold
 * gets its chip just the same (the read is filesystem-only). A late answer for a
 * Workspace the user already left is dropped by the `alive` flag, so the chip can
 * never show one project's branch on another's bar.
 *
 * `null` = nothing read yet (the chip renders nothing rather than a placeholder strip
 * that would shift the pill beside it).
 */
export function useGitBranch(workspaceDir: string | null): ChromeBranchResult | null {
  const [result, setResult] = useState<ChromeBranchResult | null>(null)
  useEffect(() => {
    const api = window.api
    if (!workspaceDir || !api?.gitBranch) {
      setResult(null)
      return
    }
    let alive = true
    void api
      .gitBranch({ workspaceDir })
      .then((next) => {
        if (alive) setResult(next)
      })
      .catch((err: unknown) => {
        if (alive) {
          setResult({
            branch: null,
            upstream: null,
            error: err instanceof Error ? err.message : String(err),
          })
        }
      })
    return () => {
      alive = false
    }
  }, [workspaceDir])
  return result
}
