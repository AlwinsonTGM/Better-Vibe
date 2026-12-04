/**
 * The session-host domain of the shared IPC contract (docs/specs/session-stage.md,
 * phase 2 — SSH session hosts): the configured `ssh` hosts a session can run on,
 * the CRUD + probe channels that manage them, and the `sessionHost` selector
 * `startThread` carries.
 *
 * A host is deliberately SMALL. It is not a connection manager — it is a name for
 * an `~/.ssh/config` alias plus the one command line that turns a remote shell into
 * an ACP server on THAT device. Everything ssh itself knows (user, port, identity
 * file, ProxyJump) stays in the user's ssh config, because sshd hosts are the
 * user's to define and duplicating that surface here would rot the moment they
 * change it.
 *
 * Keep this file free of Node/DOM imports so both sides can consume it.
 */

/** The session-host channel entries, merged into the single `IPC` const. */
export const hostsChannels = {
  /** List the configured SSH hosts (never throws — a broken file yields none). */
  hostsList: 'hosts:list',
  /** Add (or replace-by-alias) one host — see {@link SshHostRecord}. */
  hostsAdd: 'hosts:add',
  /** Forget one host by id; resolves whether one was actually removed. */
  hostsRemove: 'hosts:remove',
  /** Probe one host's ACP reachability over ssh — see {@link HostProbeResult}. */
  hostsProbe: 'hosts:probe',
} as const

/**
 * One configured SSH session host.
 *
 * `launchCommand` NEVER carries the remote directory: the transport composes
 * `cd '<dir>' && <launchCommand>` itself, so a directory edit can never require a
 * host edit (and a host edit can never quietly re-point an existing Workspace).
 *
 * `env` exists for the hosts that have no keyring: a Termux/proot Ubuntu, a
 * container, a CI box. Each entry is exported into the SAME remote shell that then
 * execs the agent (`export KEY='value';`), so `MISTRAL_API_KEY` can be supplied per
 * host without ever setting it on the machine this app runs on.
 */
export interface SshHostRecord {
  /** Durable minted id. Also the `<hostId>` half of a remote Workspace's key. */
  id: string
  /** Human label for the session-host chip (e.g. "Termux"). */
  label: string
  /** The `~/.ssh/config` alias — i.e. the ONE argument `ssh` is given. */
  sshAlias: string
  /**
   * The remote command that starts ACP, run inside `cd '<remoteDir>'`. Defaults to
   * `exec vibe-acp`; a proot host needs
   * `proot-distro login ubuntu -- bash -c 'cd . && exec vibe-acp'`-shaped wrapper.
   *
   * WITH a {@link SshHostRecord.shellCommand}, this is the command that starts ACP
   * INSIDE the environment that opens — the plain `exec vibe-acp` default is already
   * right there; do not also wrap it in the launcher.
   */
  launchCommand?: string
  /**
   * A prefix that runs ONE quoted command inside the agent's own environment —
   * for the hosts whose agent does not live in the alias's default shell. The
   * proot case again: `proot-distro login ubuntu -- bash -c`. EVERYTHING the app
   * runs on such a host goes through it — the session line (`export`s, the
   * `cd`, the launch), the probe, and the `fs/*` answerers — composed as
   * `<shellCommand> '<command>'`, so the agent's paths (`/root/…`) resolve in
   * the filesystem the agent itself uses. Optional: a plain host leaves it unset
   * and everything runs directly in the alias's shell, which IS the agent's
   * environment there.
   */
  shellCommand?: string
  /** Environment entries exported into the remote shell before the launch. */
  env?: Record<string, string>
  /** Epoch-ms the host was added — the list's stable ordering key. */
  addedAt: number
}

/** The `hostsAdd` input: everything but the fields the store mints itself. */
export type SshHostInput = Omit<SshHostRecord, 'id' | 'addedAt'>

/**
 * The result of probing a host: does `vibe-acp` answer on the other end, and which
 * version is it? Always a result — a probe is a diagnostic, so an unreachable host
 * reports `ok: false` and an error tail rather than rejecting.
 */
export interface HostProbeResult {
  ok: boolean
  /** `vibe-acp --version`'s line (trimmed), or null when the probe got no answer. */
  vibeAcpVersion: string | null
  /** The stderr tail (or a synthesized reason) when `ok` is false; else null. */
  error: string | null
}

/**
 * Where a session should run — the session-host CHIP's selection, carried to main
 * on `startThread`. `local` (or absent) is the app's original behavior byte for
 * byte: the agent is spawned on this machine in `workspaceDir`.
 *
 * For `ssh`, `StartThreadArgs.workspaceDir` is the REMOTE directory (the path the
 * remote agent sees); main composes the synthetic `ssh://<hostId>/<remoteDir>`
 * Workspace key from the two.
 */
export type SessionHostSelection = { kind: 'local' } | { kind: 'ssh'; hostId: string }
