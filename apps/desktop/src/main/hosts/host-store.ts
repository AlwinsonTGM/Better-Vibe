import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { SshHostInput, SshHostRecord } from '../../shared/ipc'

/**
 * The SSH session-host registry (docs/specs/session-stage.md, phase 2): the small
 * durable list behind the session-host chip.
 *
 * Three decisions are worth stating, because each looks arbitrary otherwise:
 *
 * 1. **In memory, persisted on mutation.** Unlike the Workspace/Thread metadata
 *    (thousands of rows, SQLite, ADR-0019) a user has a handful of hosts, and main
 *    needs to read one SYNCHRONOUSLY on a hot path — `AgentPool.createAgent` is
 *    called from `acquire`, which has no await. So the list is loaded once at
 *    startup (`load`) and every read afterwards is a synchronous map lookup; a
 *    write updates memory and the file, in that order, and rolls memory back if the
 *    file write fails so the two can never disagree about what the user configured.
 *
 * 2. **`hosts.json`, not the state database.** The file holds no conversation state
 *    and no schema worth migrating: a shape the parser below does not recognize is
 *    dropped, not migrated. That keeps a host list out of the ADR-0019 database's
 *    version gate, and lets a user hand-edit it like their ssh config.
 *
 * 3. **Add is upsert-by-alias.** An `~/.ssh/config` alias already IS the identity of
 *    a device, so re-adding `termux` with a different label/launch command updates
 *    that host in place rather than leaving two rows that behave identically. The
 *    id survives, so every Workspace key (`ssh://<id>...`) built against it keeps
 *    resolving — which is the whole point of minting an id rather than keying on the
 *    alias.
 *
 * The fs + clock + id seams are injected (Seam B) so the tests run without Electron
 * or a real profile directory.
 */

export const HOSTS_FILENAME = 'hosts.json'

/** The file's on-disk envelope. Versioned only to fail loudly on a FUTURE shape. */
const HOSTS_SCHEMA_VERSION = 1

/** The fs surface this store needs. Injectable for testing. */
export interface HostFileAccess {
  read: (filePath: string) => Promise<string>
  write: (filePath: string, contents: string) => Promise<void>
}

const NODE_HOST_FILE_ACCESS: HostFileAccess = {
  read: (filePath) => readFile(filePath, 'utf8'),
  write: async (filePath, contents) => {
    await writeFile(filePath, contents, 'utf8')
  },
}

export interface HostStoreOptions {
  /** Injected file surface (testing). Defaults to `node:fs/promises`. */
  fileAccess?: HostFileAccess
  /** Clock for `addedAt` (testing). Defaults to `Date.now`. */
  now?: () => number
  /** Id minter (testing). Defaults to `randomUUID`. */
  mintId?: () => string
}

/** The absolute path of the registry inside a profile directory. */
export function hostsPath(userDataDir: string): string {
  return join(userDataDir, HOSTS_FILENAME)
}

function isMissingFile(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

/**
 * Parse the persisted registry, tolerantly. Anything unrecognizable degrades to an
 * EMPTY list rather than throwing: a torn write or a hand-edit must not stop the app
 * from starting, and every host it can no longer read is one the user can re-add in
 * two fields.
 *
 * Per-record guards rather than a whole-file guard, so one bad row cannot take the
 * others with it. A record with no `id`/`label`/`sshAlias` is dropped; the optional
 * fields are normalized to the shapes the transport relies on (an empty
 * `launchCommand` falls back to the default at COMPOSE time, not here).
 */
export function parseHostsFile(raw: string): SshHostRecord[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  const hosts = (parsed as { hosts?: unknown } | null)?.hosts
  if (!Array.isArray(hosts)) return []
  return hosts.filter(isHostRecord).map((host) => ({ ...host }))
}

function isHostRecord(value: unknown): value is SshHostRecord {
  const host = value as Partial<SshHostRecord> | null
  return (
    !!host &&
    typeof host.id === 'string' &&
    typeof host.label === 'string' &&
    typeof host.sshAlias === 'string' &&
    typeof host.addedAt === 'number'
  )
}

/**
 * Normalize what the add-form submits. Throws a readable error instead of persisting
 * something the transport would later reject — the renderer surfaces the message
 * inline, so the user learns what is wrong while the form is still open.
 *
 * The alias check is the security-relevant one: the alias becomes the first
 * non-option argv element of `ssh`, so a value starting with `-` would be read as an
 * ssh OPTION (e.g. `-oProxyCommand=…`) and a value containing whitespace/shell
 * metacharacters could not survive quoting as one argument.
 */
export function normalizeHostInput(input: SshHostInput): SshHostInput {
  const label = input.label.trim()
  const sshAlias = input.sshAlias.trim()
  if (!label) throw new Error('A host needs a label.')
  if (!sshAlias) throw new Error('A host needs an ssh alias (e.g. `termux`).')
  if (sshAlias.startsWith('-')) throw new Error('An ssh alias cannot start with `-`.')
  if (!/^[A-Za-z0-9_.@:-]+$/.test(sshAlias)) {
    throw new Error('An ssh alias may only contain letters, digits and . _ @ : -')
  }

  const launchCommand = input.launchCommand?.trim()
  const shellCommand = input.shellCommand?.trim()
  // Same leading-`-` refusal as the alias: the composed one-shot line starts with
  // this value, and ssh hands the WHOLE line to the remote shell — a leading dash
  // there can only ever be a mistake (or worse, an option-looking injection).
  if (shellCommand?.startsWith('-')) {
    throw new Error('A shell command cannot start with `-`.')
  }
  const env = normalizeEnv(input.env)
  return {
    label,
    sshAlias,
    ...(launchCommand ? { launchCommand } : {}),
    ...(shellCommand ? { shellCommand } : {}),
    ...(env ? { env } : {}),
  }
}

/**
 * Keep only well-formed `KEY=VALUE` entries: an env NAME has to be a POSIX
 * identifier (it is written into the remote shell as `export NAME='…'`), so a key
 * with a space or a quote is dropped rather than emitted into a shell line.
 */
function normalizeEnv(env: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!env) return undefined
  const entries = Object.entries(env).filter(([key]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(key))
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}

export class HostStore {
  private readonly filePath: string
  private readonly fileAccess: HostFileAccess
  private readonly now: () => number
  private readonly mintId: () => string
  /** Loaded list, in insertion order. Read synchronously; see the class doc. */
  private hosts: SshHostRecord[] = []
  /** Serializes writes so two quick adds cannot interleave their file contents. */
  private saveTail: Promise<void> = Promise.resolve()

  constructor(userDataDir: string, options: HostStoreOptions = {}) {
    this.filePath = hostsPath(userDataDir)
    this.fileAccess = options.fileAccess ?? NODE_HOST_FILE_ACCESS
    this.now = options.now ?? Date.now
    this.mintId = options.mintId ?? randomUUID
  }

  /**
   * Read the registry once. Best-effort by design: an unreadable file logs and
   * leaves the list EMPTY (the app starts with no SSH hosts) — never rejects, so it
   * cannot block app startup.
   */
  async load(): Promise<void> {
    try {
      this.hosts = parseHostsFile(await this.fileAccess.read(this.filePath))
    } catch (error) {
      if (!isMissingFile(error)) console.error('[vibe-mistro:hosts] failed to read hosts:', error)
      this.hosts = []
    }
  }

  /** Every configured host, oldest first (the chip's menu order). */
  list(): SshHostRecord[] {
    return this.hosts.map((host) => ({ ...host }))
  }

  /** One host by id, or null (an unknown id means a stale `ssh://` Workspace). */
  get(id: string): SshHostRecord | null {
    const host = this.hosts.find((h) => h.id === id)
    return host ? { ...host } : null
  }

  /**
   * Add a host, or update the one already configured for the same ssh alias (see
   * the class doc's third note). Persists before returning; on a write failure the
   * in-memory change is rolled back and the error rethrown, so the chip never shows
   * a host that will be gone after a restart.
   */
  async add(input: SshHostInput): Promise<SshHostRecord> {
    const normalized = normalizeHostInput(input)
    const existing = this.hosts.find((h) => h.sshAlias === normalized.sshAlias)
    const record: SshHostRecord = {
      id: existing?.id ?? this.mintId(),
      label: normalized.label,
      sshAlias: normalized.sshAlias,
      ...(normalized.launchCommand ? { launchCommand: normalized.launchCommand } : {}),
      ...(normalized.env ? { env: normalized.env } : {}),
      addedAt: existing?.addedAt ?? this.now(),
    }
    const previous = this.hosts
    this.hosts = existing
      ? this.hosts.map((h) => (h.id === existing.id ? record : h))
      : [...this.hosts, record]
    try {
      await this.persist()
    } catch (error) {
      this.hosts = previous
      throw error
    }
    return { ...record }
  }

  /**
   * Forget a host. Resolves whether one was removed. Deliberately does NOT touch the
   * Persisted Workspaces that were opened on it: their `ssh://<id>/<dir>` keys stay
   * readable history (the transcript is still theirs), and connecting to one now
   * fails with "host not configured" rather than silently re-homing the agent.
   */
  async remove(id: string): Promise<boolean> {
    const previous = this.hosts
    const next = this.hosts.filter((h) => h.id !== id)
    if (next.length === previous.length) return false
    this.hosts = next
    try {
      await this.persist()
    } catch (error) {
      this.hosts = previous
      throw error
    }
    return true
  }

  /** Write the whole list, preserving add order. Serialized behind `saveTail`. */
  private persist(): Promise<void> {
    const contents = `${JSON.stringify({ schemaVersion: HOSTS_SCHEMA_VERSION, hosts: this.hosts }, null, 2)}\n`
    const pending = this.saveTail.then(() => this.fileAccess.write(this.filePath, contents))
    // A rejected tail must not poison the NEXT write (each mutation already handles
    // its own failure), so the stored tail always settles as resolved.
    this.saveTail = pending.catch(() => undefined)
    return pending
  }
}
