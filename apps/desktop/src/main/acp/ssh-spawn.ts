import { execFile, spawn } from 'node:child_process'
import type { ChildProcessLike, SpawnFn } from './client'
import type { HostProbeResult, SshHostRecord } from '../../shared/ipc'

/**
 * The SSH transport for a remote ACP session (docs/specs/session-stage.md, phase 2).
 *
 * The app drives `vibe-acp` over newline-delimited JSON-RPC on stdio — that is the
 * ONLY thing an agent session needs (ADR-0001: no language server, no embedded
 * model). `ssh` gives us exactly that pipe to another machine, so a remote host is
 * not a second transport but the SAME transport with a different process behind it:
 * `createSshSpawn` returns the very `SpawnFn` `AcpClient` already takes, and the
 * child it starts is `ssh <alias> '<cd … && exec vibe-acp>'`. Nothing above the
 * spawn seam knows the agent is remote.
 *
 * THREE THINGS THIS FILE DELIBERATELY OWNS, each of which would otherwise leak:
 *
 * 1. **Remote quoting.** The remote command is handed to a shell on the OTHER side,
 *    so it is assembled here, once, by a pure function (`composeRemoteCommand`) with
 *    its own tests. The remote directory is single-quote-escaped via `shellQuote` and
 *    a directory CONTAINING a quote is refused outright — a `'` in a project path is
 *    a typo far more often than an intention, and refusing is the only failure mode
 *    that cannot silently run something else.
 *
 * 2. **The environment.** Host `env` entries cannot ride the ssh process's own env
 *    (ssh does not forward it); they are exported into the REMOTE shell, which is
 *    what makes an API key work on a device with no keyring. The LOCAL ssh process
 *    gets `TERM=dumb` so the remote side never tries to be a terminal.
 *
 * 3. **The seam.** Both the pipe (`SpawnFn`) and the one-shot exec (`SshExec` — used
 *    by `probeHost` and by the remote `fs/*` answerers) are injected, so every test
 *    in this file runs without an ssh binary, a network, or a phone.
 */

/** ssh refuses to prompt in BatchMode; the TCP connect gives up after this long. */
const CONNECT_TIMEOUT_SECONDS = 15

/**
 * How long a one-shot remote command (probe, `fs/*`) may take end to end. Well above
 * `ConnectTimeout` because it also covers the remote side actually running the
 * command — a phone can take seconds to fork anything — while still bounding a hung
 * ssh so an unanswered `fs/read_text_file` can never wedge a turn forever.
 */
export const SSH_EXEC_TIMEOUT_MS = 30_000

/** What a one-shot remote command produced. Never throws for a non-zero exit. */
export interface SshExecResult {
  code: number | null
  stdout: string
  stderr: string
}

/** Runs `command args…` to completion. Injected for testing. */
export type SshExecFn = (
  command: string,
  args: string[],
  options: { env?: NodeJS.ProcessEnv },
) => Promise<SshExecResult>

function isMissingBinary(error: unknown): boolean {
  return typeof (error as { code?: unknown } | null)?.code === 'string'
}

/**
 * The default one-shot exec: `execFile`, so no shell is involved on THIS side (the
 * remote side gets its own shell through ssh, as it must). A non-zero exit is a
 * RESULT, not an exception — every caller here reports command failures to the user,
 * so throwing would only force the same handling twice.
 */
export const defaultSshExec: SshExecFn = (command, args, options) =>
  new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { env: options.env, timeout: SSH_EXEC_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error && isMissingBinary(error)) {
          reject(error) // ssh itself is not installed — nothing to report about the host
          return
        }
        const code = error ? ((error as { code?: unknown }).code as number) ?? 1 : 0
        resolve({ code: typeof code === 'number' ? code : 1, stdout, stderr })
      },
    )
  })

/**
 * The ssh argv every call here shares: `-o BatchMode=yes` (never prompt — there is no
 * terminal to prompt on, and a prompt would deadlock the pipeline), `-o
 * ConnectTimeout=15` (a powered-off phone fails in seconds instead of hanging), then
 * the alias and the remote command as ONE argument (ssh joins the tail itself and hands
 * it to the remote shell — splitting it here would let our quoting and its quoting
 * disagree). `-T` pins "no pseudo-terminal" even where a parent process might otherwise
 * suggest one: an ACP stream needs the raw pipe.
 */
export function sshArgs(host: SshHostRecord, remoteCommand: string): string[] {
  return [
    '-o',
    'BatchMode=yes',
    '-o',
    `ConnectTimeout=${CONNECT_TIMEOUT_SECONDS}`,
    '-T',
    host.sshAlias,
    remoteCommand,
  ]
}

/**
 * Single-quote `value` for a POSIX shell, refusing the two bytes that no quoting can
 * make safe inside a single-quoted word: a newline and a NUL. Embedded single quotes
 * are spliced the standard way (`'\''`), because a path is data we were given, not a
 * command that must parse.
 */
export function shellQuote(value: string): string {
  if (/[\n\r\0]/.test(value)) {
    throw new Error('a remote path cannot contain a newline or a NUL byte')
  }
  return `'${value.replace(/'/g, `'\\''`)}'`
}

/**
 * Wrap a ONE-SHOT remote command for a host whose agent does not live in the
 * alias's own shell (docs/specs/session-stage.md, phase 2 — the proot case). With
 * `shellCommand` set, every one-shot (the probe, the fs/* answerers) runs as
 * `<shellCommand> '<command>'` — the same filesystem the agent reads and writes,
 * so a `/root/…` path resolves the way the agent means it. Without one, the command
 * runs directly in the alias's shell, which IS the agent's environment on a plain
 * host. The inner command is quoted as one word: the shell prefix sees exactly one
 * argument, never a re-parsed command line.
 */
export function wrapOneShotCommand(host: SshHostRecord, command: string): string {
  const shellCommand = host.shellCommand?.trim()
  return shellCommand ? `${shellCommand} ${shellQuote(command)}` : command
}

/**
 * Validate the remote directory before it is composed into a remote shell line.
 * Refuses an empty dir and any `'` — see the file doc: mis-quoting a project path is
 * the one failure that could run a different command than the user asked for.
 */
export function normalizeRemoteDir(remoteDir: string): string {
  const trimmed = remoteDir.trim()
  if (!trimmed) throw new Error('the remote directory cannot be empty')
  if (trimmed.includes("'")) {
    throw new Error('the remote directory cannot contain a single quote')
  }
  if (/[\n\r\0]/.test(trimmed)) {
    throw new Error('the remote directory cannot contain a newline or a NUL byte')
  }
  return trimmed
}

/** The launch command a host uses when it does not override one. */
export const DEFAULT_LAUNCH_COMMAND = 'exec vibe-acp'

/**
 * Compose the remote shell line for one session: `[export K='v'; ]cd '<dir>' && <launch>`.
 *
 * Order matters twice over. The exports come FIRST so the agent exec'd by the launch
 * command inherits them (an export after the `&&` would only affect the launcher). And
 * `cd` comes before the launch because a launch command may legitimately re-enter the
 * same directory (`proot-distro login ubuntu -- bash -c 'cd . && exec vibe-acp'`), which
 * only makes sense relative to the project directory.
 */
export function composeRemoteCommand(input: {
  remoteDir: string
  launchCommand?: string
  shellCommand?: string
  env?: Record<string, string>
}): string {
  const remoteDir = normalizeRemoteDir(input.remoteDir)
  const launch = input.launchCommand?.trim() || DEFAULT_LAUNCH_COMMAND
  const exports = Object.entries(input.env ?? {})
    .map(([key, value]) => `export ${key}=${shellQuote(value)}; `)
    .join('')
  const plain = `${exports}cd ${remoteDirExpression(remoteDir)} && ${launch}`
  // A shellCommand host runs the WHOLE session line inside the environment that
  // shellCommand opens — the `cd` included. This was found against the real proot
  // device: composing `cd '/root' && proot-distro login …` in the OUTER shell fails
  // (the outer side has no /root), and exporting env there would never reach the
  // agent either. So the plain composition becomes ONE quoted argument.
  const shellCommand = input.shellCommand?.trim()
  return shellCommand ? `${shellCommand} ${shellQuote(plain)}` : plain
}

/**
 * The `cd` argument for a remote dir, with `~` resolved through `$HOME`.
 *
 * This is not decoration — it was found against the real device: `cd '~'` FAILS, because
 * tilde expansion happens BEFORE quote removal, so a single-quoted `~` is a literal
 * directory named `~`. Since `~` is the stage's default remote dir, the naive composition
 * would have failed on every host for the common case. So a leading `~` becomes `$HOME`
 * (double-quoted, expanded by the remote shell, still safe because no part of it is
 * attacker-controlled text) and any tail is single-quoted data as usual:
 *
 *   `~`        -> `"$HOME"`
 *   `~/work`   -> `"$HOME"/'work'`
 *   `/abs/path`-> `'/abs/path'`
 *
 * `~user` is deliberately NOT resolved: it needs the remote passwd database, so it stays a
 * literal (and fails loudly) rather than guessing at a home directory this side cannot see.
 */
export function remoteDirExpression(remoteDir: string): string {
  const dir = normalizeRemoteDir(remoteDir)
  if (dir === '~') return '"$HOME"'
  if (dir.startsWith('~/')) return `"$HOME"/${shellQuote(dir.slice(2))}`
  return shellQuote(dir)
}

export interface SshSpawnOptions {
  /** The REMOTE directory the agent runs in (not a local path). */
  cwd: string
  /** Environment for the LOCAL ssh process; `TERM` is always forced to `dumb`. */
  env?: NodeJS.ProcessEnv
  /** Injected process factory (testing). Defaults to `node:child_process.spawn`. */
  spawn?: SpawnFn
}

/**
 * The default process factory: a plain `spawn`, NOT `resolveAgentSpawn` (that helper
 * exists to unwrap an npm/pip shim for `vibe-acp`; `ssh` is a real executable on every
 * platform we ship). stdout/stdin stay piped so `AcpClient` can wire the JSON-RPC
 * stream straight through.
 */
const defaultSshSpawn: SpawnFn = (command, args, options) =>
  spawn(command, args, {
    env: options.env,
    stdio: ['pipe', 'pipe', 'pipe'],
  }) as unknown as ChildProcessLike

/**
 * Build the `SpawnFn` that runs this host's ACP agent over ssh.
 *
 * `AcpClient` calls the factory with its own `command`/`args` (`vibe-acp`), which are
 * IGNORED here on purpose: on a remote host the launch line is the HOST's business
 * (`launchCommand`), and letting the client's default leak through would run a
 * `vibe-acp` that may not be on the remote PATH at all. The composed line is built
 * INSIDE the returned function, so a bad remote directory surfaces on the normal
 * spawn-failure path (a readable error on the session stage) instead of as an
 * exception from `new WorkspaceAgent`.
 */
export function createSshSpawn(host: SshHostRecord, options: SshSpawnOptions): SpawnFn {
  const spawnFn = options.spawn ?? defaultSshSpawn
  return (_command, _args, spawnOptions) => {
    const remoteCommand = composeRemoteCommand({
      remoteDir: options.cwd,
      launchCommand: host.launchCommand,
      shellCommand: host.shellCommand,
      env: host.env,
    })
    return spawnFn('ssh', sshArgs(host, remoteCommand), {
      // The login-shell env (PATH for `ssh` itself, HOME for `~/.ssh/config`,
      // SSH_AUTH_SOCK for the agent) plus `TERM=dumb`: the remote side is a pipe, not
      // a terminal, and ncurses-flavored CLIs behave better told so.
      env: { ...(spawnOptions.env ?? options.env ?? process.env), TERM: 'dumb' },
    })
  }
}

/** The probe command: is `vibe-acp` on the remote PATH, and which version answers? */
const PROBE_COMMAND = 'command -v vibe-acp >/dev/null 2>&1 && vibe-acp --version'

/** How much of a failed probe's stderr we keep (the tail is where ssh explains itself). */
const PROBE_ERROR_TAIL = 500

/**
 * What a SILENT failure means. Said out loud because the probe runs against the plain
 * alias: a host that reaches its agent through `proot-distro` reports "not found" here
 * while sessions work fine, and a message that only said "failed" would send the user
 * hunting for a problem they do not have.
 */
const NOT_FOUND_MESSAGE =
  '`vibe-acp` was not found on the remote PATH. If this host reaches its agent through a ' +
  'container or proot (a launch command), sessions still work — the probe only checks the plain alias.'


/**
 * Probe a host: run `vibe-acp --version` over ssh and report what came back.
 *
 * This is a DELIBERATE, user-initiated action ("Test connection"), never a side
 * effect of selecting a host: a wrong alias makes ssh either prompt (impossible under
 * BatchMode — it fails) or hang until ConnectTimeout, and paying that while the user
 * is merely browsing the menu would be rude.
 *
 * Known limitation, documented rather than guessed at: WITHOUT a `shellCommand`,
 * the probe runs against the PLAIN alias, so on a host whose `vibe-acp` lives inside
 * `proot-distro` it can report "not found" even though a session works (the session
 * goes through the host's `launchCommand`, which re-enters the distribution). WITH a
 * `shellCommand` the probe runs inside that same environment and answers for real.
 * The not-found message says so instead of claiming the host is broken.
 */
export async function probeHost(
  host: SshHostRecord,
  deps: { exec?: SshExecFn; env?: NodeJS.ProcessEnv } = {},
): Promise<HostProbeResult> {
  const exec = deps.exec ?? defaultSshExec
  try {
    const result = await exec('ssh', sshArgs(host, wrapOneShotCommand(host, PROBE_COMMAND)), {
      env: deps.env,
    })
    if (result.code === 0) {
      const version = result.stdout
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line.length > 0)
      if (version) return { ok: true, vibeAcpVersion: version, error: null }
    }
    // A failed `command -v` short-circuits the `&&`, so "not found" is SILENT (no
    // stderr at all) while a real ssh failure always says something. Treating silence
    // as not-found is what lets this name the proot case instead of echoing nothing.
    const output = (result.stderr || result.stdout).trim()
    return {
      ok: false,
      vibeAcpVersion: null,
      error: (output || NOT_FOUND_MESSAGE).slice(-PROBE_ERROR_TAIL),
    }
  } catch (error) {
    // ssh itself could not be started (ENOENT) — report it like any other failure.
    return {
      ok: false,
      vibeAcpVersion: null,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}
