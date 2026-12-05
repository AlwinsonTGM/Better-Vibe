import type { SessionHostSelection, SshHostRecord, StartThreadArgs } from '../../shared/ipc'
import { sshWorkspaceDir } from '../../shared/ssh-workspace'
import type { SessionHost } from '../workspace-agent'

/**
 * Resolving a `startThread` request into WHAT to connect to (docs/specs/session-stage.md,
 * phase 2). This is the one place a renderer's `{workspaceDir, sessionHost}` becomes the
 * pair main actually needs:
 *
 *   `workspaceKey` — what the warm pool keys on and what the metadata store persists. For
 *                    a local Workspace that is the directory itself (unchanged); for a
 *                    remote one it is the synthetic `ssh://<hostId>/<remoteDir>`.
 *   `sessionHost`  — where the agent runs, including the host record the transport needs
 *                    and the REMOTE dir to hand ACP.
 *
 * Pure over an injected host lookup, so every branch — including the two ways a remote
 * request can be wrong — is testable without Electron, a store, or a phone. The caller
 * renders `error` as the failed connect's message, which is why each one names the FIX
 * rather than the cause: "add the host again", "enter a remote directory".
 */
export type SessionHostTarget =
  | { ok: true; workspaceKey: string; sessionHost: SessionHost }
  | { ok: false; error: string }

export function resolveSessionHostTarget(
  args: Pick<StartThreadArgs, 'workspaceDir' | 'sessionHost'>,
  lookupHost: (hostId: string) => SshHostRecord | null,
): SessionHostTarget {
  const selection: SessionHostSelection = args.sessionHost ?? { kind: 'local' }
  if (selection.kind === 'local') {
    return { ok: true, workspaceKey: args.workspaceDir, sessionHost: { kind: 'local' } }
  }

  const host = lookupHost(selection.hostId)
  if (!host) {
    // A Workspace whose host was removed keeps its `ssh://<id>/…` dir (the transcript is
    // still its own history), so opening it again lands here — and the honest answer is
    // "that host is gone", never a silent fallback to some other host.
    return {
      ok: false,
      error: 'That SSH host is no longer configured. Add it again to open this workspace.',
    }
  }
  const workspaceKey = sshWorkspaceDir(host.id, args.workspaceDir)
  if (!workspaceKey) {
    return { ok: false, error: 'Enter a remote directory to start a session on this host.' }
  }
  return { ok: true, workspaceKey, sessionHost: { kind: 'ssh', host, remoteDir: args.workspaceDir.trim() } }
}

/**
 * The display name a remote Workspace gets in the recents list: the LAST segment of the
 * remote path (`/home/u/work` and `~/work` both read `work`), with `~` standing in for a
 * home directory so a session started at `~` is not named "". POSIX rules on purpose —
 * the path belongs to the remote device, not to this one, so `node:path`'s platform
 * rules would be the wrong answer on Windows.
 */
export function remoteWorkspaceDisplayName(remoteDir: string): string {
  const segments = remoteDir.trim().split('/').filter((segment) => segment.length > 0)
  return segments.at(-1) ?? '~'
}
