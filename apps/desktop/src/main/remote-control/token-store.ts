import { randomBytes } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * The Remote control listener's tiny persisted state (session-stage phase 3): the
 * per-install token and whether the user has the listener turned on.
 *
 * Why a file of its own, beside `theme.json`, rather than the state database
 * (ADR-0019): this has to be readable BEFORE the listener can answer anything and
 * before a store exists on the launch path — it is bootstrap-shaped, like the
 * theme preference, not conversation data. A failed read degrades to "off with a
 * fresh token", which is the safe direction twice over: the port stays closed, and
 * a rotated token invalidates every URL anybody kept.
 *
 * Why the token is persisted at all instead of minted per launch: the URL is typed
 * once on a phone and (in practice) bookmarked. A token that changed every start
 * would force a trip back to Settings every time — the exact friction that would
 * push a user to leave the listener on permanently.
 *
 * The token is 32 random bytes, hex-encoded (64 chars). That is the same entropy
 * class as a session token, and it is the ONLY credential: whoever holds it can
 * read status and (v1) send prompts. It is never logged — not at mint, not on
 * authentication failure, not in the `/status` handler's error paths.
 */

export const REMOTE_CONTROL_FILENAME = 'remote-control.json'

/** 32 random bytes — 256 bits, hex so it survives a URL unescaped. */
export function mintRemoteControlToken(): string {
  return randomBytes(32).toString('hex')
}

export function remoteControlPath(userDataDir: string): string {
  return join(userDataDir, REMOTE_CONTROL_FILENAME)
}

/** The persisted shape. `enabled` absent/false means: do not bind anything. */
export interface RemoteControlFile {
  token: string
  enabled: boolean
}

export interface RemoteControlFileAccess {
  read: (filePath: string) => Promise<string>
  write: (filePath: string, contents: string) => Promise<void>
}

const NODE_REMOTE_CONTROL_FILE_ACCESS: RemoteControlFileAccess = {
  read: (filePath) => readFile(filePath, 'utf8'),
  write: async (filePath, contents) => {
    await writeFile(filePath, contents, 'utf8')
  },
}

function isMissingFile(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

/**
 * Parse a persisted file tolerantly. The two fields are validated INDEPENDENTLY:
 * a file that is not JSON at all keeps nothing (no token, and — importantly —
 * `enabled` false, because a corrupt file must never read as an activation
 * request), while a well-formed file with an unusable token still honours an
 * explicit `enabled: true` and simply earns a fresh token on the next load. The
 * alternative (one field invalidates the other) would silently switch the
 * listener off for a typo the user never made.
 */
export function parseRemoteControlFile(raw: string): { token: string | null; enabled: boolean } {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { token: null, enabled: false }
  }
  if (!parsed || typeof parsed !== 'object') return { token: null, enabled: false }
  const record = parsed as Record<string, unknown>
  const token = typeof record.token === 'string' && record.token.length > 0 ? record.token : null
  return { token, enabled: record.enabled === true }
}

/**
 * The store: one small JSON file, read once at launch and written on every
 * toggle. Writes are serialized on a tail like `ThemePreferenceStore`'s so a fast
 * on/off/on cannot land out of order on disk.
 */
export class RemoteControlStore {
  private readonly filePath: string
  private saveTail: Promise<void> = Promise.resolve()

  constructor(
    userDataDir: string,
    private readonly fileAccess: RemoteControlFileAccess = NODE_REMOTE_CONTROL_FILE_ACCESS,
  ) {
    this.filePath = remoteControlPath(userDataDir)
  }

  /**
   * Read the persisted state, minting + persisting the token on first run (or
   * after a corrupt file). Never throws: an unreadable file degrades to a fresh
   * in-memory token with the listener off, which is correct but not durable — the
   * next launch mints another, and the phone's saved URL is stale. Best-effort is
   * the right failure here: refusing to open Settings would be worse.
   */
  async load(): Promise<RemoteControlFile> {
    let token: string | null = null
    let enabled = false
    try {
      const parsed = parseRemoteControlFile(await this.fileAccess.read(this.filePath))
      token = parsed.token
      enabled = parsed.enabled
    } catch (error) {
      if (!isMissingFile(error)) {
        console.error('[remote-control] failed to read state:', error)
      }
    }
    if (token) return { token, enabled }
    const minted = mintRemoteControlToken()
    // Persist immediately: a token that only lives in memory would be handed to
    // the user's phone and then silently replaced on the next launch.
    await this.save({ token: minted, enabled })
    return { token: minted, enabled }
  }

  save(state: RemoteControlFile): Promise<void> {
    const pending = this.saveTail.then(() =>
      this.fileAccess.write(
        this.filePath,
        `${JSON.stringify({ token: state.token, enabled: state.enabled }, null, 2)}\n`,
      ),
    )
    this.saveTail = pending.catch((error: unknown) => {
      console.error('[remote-control] failed to persist state:', error)
    })
    return this.saveTail
  }
}
