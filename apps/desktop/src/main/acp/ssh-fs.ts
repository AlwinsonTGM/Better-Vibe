import type { ReadTextFn } from './fs-read'
import type { WriteTextFn } from './fs-write'
import { shellQuote, sshArgs, wrapOneShotCommand, type SshExecFn } from './ssh-spawn'
import type { SshHostRecord } from '../../shared/ipc'

/**
 * The remote `fs/read_text_file` / `fs/write_text_file` answerers (docs/specs/
 * session-stage.md, phase 2).
 *
 * Why this exists at all: `vibe-acp` does NOT read project files itself — it asks the
 * CLIENT to (acp-capture §5, §7, `fs/read_text_file` / `fs/write_text_file`). Locally
 * that means `node:fs` (fs-read.ts / fs-write.ts). Remotely it means the file lives on
 * the OTHER machine, so a local read would answer with the wrong file — or, worse, a
 * write would LAND locally while the agent believes it edited the remote project.
 *
 * The transport is one ssh exec per call, base64-framed in both directions:
 *
 *   read : ssh <alias> "base64 -w0 '<path>'"          -> decode here
 *   write: ssh <alias> "printf %s '<b64>' | base64 -d > '<path>'"
 *
 * base64 rather than raw bytes because the pipe is a UTF-8 text channel in both
 * directions: a file with CRLF, a lone 0xFF or a NUL would be mangled (or truncated at
 * the NUL) by any line-based handling on the way. Base64 makes the payload ASCII-safe,
 * and — for writes — keeps the content off the command line as anything other than
 * shell-inert characters (`A–Za–z0–9+/=`, all safe inside single quotes), which is why
 * no stdin plumbing is needed on the exec seam.
 *
 * PATH POLICY, deliberately different from the local side: a local write is confined to
 * the Workspace (ADR-0004) by symlink-resolved path comparison. That machinery cannot
 * exist here — the paths are the REMOTE agent's, they mean nothing to this filesystem,
 * and resolving them against local paths would reject every legitimate write. So the
 * remote path is taken as given (it is the agent's own project path, and the user
 * approved the tool call that produced it) and quoted for the remote shell instead.
 *
 * ENVIRONMENT, via the host's optional `shellCommand` (see ssh-spawn's
 * {@link wrapOneShotCommand}): the agent may live in an environment the alias's own
 * shell does not show (the proot case), and its paths only MEAN something there — so
 * a host that declares one gets every read/write wrapped in it, landing the answerer
 * on the same filesystem the agent reads and writes.
 */

/** base64 the path and stream it out unbounded in line width (`-w0`, GNU coreutils). */
function readCommand(remotePath: string): string {
  return `base64 -w0 ${shellQuote(remotePath)}`
}

/** Decode stdin's base64 into the target path, overwriting as the local writer does. */
function writeCommand(remotePath: string, base64: string): string {
  return `printf %s ${shellQuote(base64)} | base64 -d > ${shellQuote(remotePath)}`
}

/** How much of a failed command's stderr we report (the tail is the explanation). */
const ERROR_TAIL = 500

function failureMessage(result: { code: number | null; stdout: string; stderr: string }): string {
  const detail = (result.stderr || result.stdout).trim().slice(-ERROR_TAIL)
  return detail || `ssh exited with code ${String(result.code)}`
}

export interface SshFileAccessDeps {
  /** The ssh one-shot executor (injected; see ssh-spawn.ts). */
  exec: SshExecFn
  /** Environment for the local ssh process. */
  env?: NodeJS.ProcessEnv
}

/**
 * A `ReadTextFn` that reads the REMOTE path over ssh and hands back its text.
 *
 * Non-UTF-8 is a clean rejection, not mojibake: base64 tells us the exact bytes, so the
 * decoded text is round-tripped and a file that does not survive that (a binary, a
 * legacy-encoded source) fails with an explicit message instead of replacing characters
 * with U+FFFD — an agent reading a silently corrupted file is far worse than an agent
 * told the file is not text.
 */
export function createSshReadTextFile(host: SshHostRecord, deps: SshFileAccessDeps): ReadTextFn {
  return async (path: string) => {
    const result = await deps.exec('ssh', sshArgs(host, wrapOneShotCommand(host, readCommand(path))), {
      env: deps.env,
    })
    if (result.code !== 0) throw new Error(`could not read ${path} on ${host.label}: ${failureMessage(result)}`)
    // Tolerate a base64 that wrapped despite `-w0` (a host whose base64 predates the
    // flag): every base64 alphabet is whitespace-free, so stripping it is lossless.
    const bytes = Buffer.from(result.stdout.replace(/\s+/g, ''), 'base64')
    const text = bytes.toString('utf8')
    if (!Buffer.from(text, 'utf8').equals(bytes)) {
      throw new Error(`${path} is not valid UTF-8 text (on ${host.label})`)
    }
    return text
  }
}

/**
 * A `WriteTextFn` that writes the REMOTE path over ssh.
 *
 * The parent directory is NOT created: the local write path does not create one either,
 * and silently `mkdir -p`-ing an arbitrary path the agent named would widen what an
 * approved write can touch. A missing directory surfaces as the agent's own error,
 * exactly as it does locally.
 */
export function createSshWriteTextFile(host: SshHostRecord, deps: SshFileAccessDeps): WriteTextFn {
  return async (path: string, content: string) => {
    const base64 = Buffer.from(content, 'utf8').toString('base64')
    const result = await deps.exec(
      'ssh',
      sshArgs(host, wrapOneShotCommand(host, writeCommand(path, base64))),
      { env: deps.env },
    )
    if (result.code !== 0) throw new Error(`could not write ${path} on ${host.label}: ${failureMessage(result)}`)
  }
}
