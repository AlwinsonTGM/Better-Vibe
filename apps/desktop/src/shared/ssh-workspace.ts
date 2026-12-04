/**
 * The synthetic DIRECTORY KEY of a Workspace that runs on an SSH host.
 *
 * The whole app identifies a Workspace by its directory: the warm-agent pool keys
 * on it, "recent projects" orders by it, the transcript bridge and the metadata
 * table join on it. A remote Workspace therefore needs a directory-shaped handle
 * that (a) can never collide with a real local path and (b) still says WHICH host
 * and WHICH remote directory it means. `ssh://<hostId><remoteDir>` is exactly that:
 * an absolute-looking string no filesystem on either side would produce, whose two
 * halves are recoverable without a second record to keep in sync.
 *
 * That last property is why there is no `hostId`/`remoteDir` column on the
 * persisted Workspace row (see `main/index.ts`'s `recordWorkspaceOpen` note): the
 * key IS the record, so the two can never disagree. A host record that is later
 * removed leaves the key parseable but unresolvable — which is the honest state
 * ("this Workspace lived on a host you deleted"), and the connection attempt then
 * fails with a readable error instead of conjuring a default host.
 *
 * Format, both directions, deliberately literal:
 *   hostId    : the first path segment after the scheme (a uuid — never a `/`)
 *   remoteDir : EVERYTHING after it, minus the leading slash we insert when the
 *               remote dir is `~`-relative (`~/work` -> `ssh://h/~/work`), so an
 *               absolute `/home/u/work` and a `~/work` round-trip unchanged.
 *
 * No Node/DOM imports: main, the preload bridge and the renderer all read this.
 */

const SCHEME = 'ssh://'

/** True for a synthetic SSH Workspace key (never a real local path). */
export function isSshWorkspaceDir(dir: string): boolean {
  return dir.startsWith(SCHEME)
}

/**
 * Compose the key for a Workspace on `hostId` at `remoteDir` (which may be
 * absolute or `~`-relative — the remote agent accepts either as a `session/new`
 * `cwd`). Returns null for a remote dir we cannot encode faithfully (empty), so a
 * caller can refuse the selection instead of persisting a key that reads back
 * differently.
 */
export function sshWorkspaceDir(hostId: string, remoteDir: string): string | null {
  const trimmed = remoteDir.trim()
  if (!hostId || !trimmed) return null
  // A nested `ssh://` would make the host half ambiguous; refuse rather than guess.
  if (isSshWorkspaceDir(trimmed)) return null
  // `~/x` needs a separator (`ssh://h/~/x`) so parsing can find the host id; an
  // absolute path already carries one, and anything else relative gets one.
  const separator = trimmed.startsWith('/') ? '' : '/'
  return `${SCHEME}${hostId}${separator}${trimmed}`
}

/**
 * Split a key back into its host id and remote dir, or null when `dir` is not an
 * SSH key (a local Workspace — the overwhelmingly common case). Inverse of
 * {@link sshWorkspaceDir} for every value that function can produce.
 */
export function parseSshWorkspaceDir(dir: string): { hostId: string; remoteDir: string } | null {
  if (!isSshWorkspaceDir(dir)) return null
  const rest = dir.slice(SCHEME.length)
  const slash = rest.indexOf('/')
  if (slash <= 0) return null
  const hostId = rest.slice(0, slash)
  const tail = rest.slice(slash)
  // `ssh://h/~/work` -> `~/work`; `ssh://h/home/u/work` -> `/home/u/work`.
  const remoteDir = tail.startsWith('/~') ? tail.slice(1) : tail
  return { hostId, remoteDir }
}
