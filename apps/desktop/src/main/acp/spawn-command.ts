import { existsSync } from 'node:fs'
import { win32 } from 'node:path'

/**
 * Resolving the agent command for a Windows spawn (T4, prism-v1).
 *
 * `vibe-acp` is not always a native executable on Windows: an npm/pipx-style install
 * drops `vibe-acp.cmd` (a batch shim) on PATH, and a checkout drops an extensionless
 * shebang script. `child_process.spawn` can start NEITHER directly — libuv only appends
 * `.exe` when it searches PATH, and Node refuses to spawn a `.cmd`/`.bat` without a
 * shell (the CVE-2024-27980 fix throws `EINVAL`). Both failures look the same from the
 * UI: the agent never connects.
 *
 * So: search PATH for a Windows-runnable form of the command, and when the winner is a
 * batch shim, launch it through `cmd.exe /d /s /c`, which is what a shim expects.
 * Everything except Windows is returned untouched (`spawn` honours a shebang there),
 * and a command that names a path is used as given.
 *
 * Args are only forwarded on the `cmd.exe` path when there are none: quoting a batch
 * command line safely is a shell-quoting problem, and this transport never passes argv
 * to the agent (`AcpClient` sends its arguments over stdio). A call that does pass args
 * is left alone rather than half-quoted.
 */

/** The Windows extensions worth probing, in the order `cmd.exe` itself would. */
const WINDOWS_EXTENSIONS = ['.exe', '.com', '.cmd', '.bat'] as const

export interface AgentSpawnPlan {
  file: string
  args: string[]
  /**
   * Hand the command line to `cmd.exe` untouched. The doubled quotes below are what
   * makes a path with spaces survive cmd's own quote handling (verified: single quotes
   * and Node's `shell: true` both break on `…/Vibe Better Design/…`).
   */
  verbatim?: boolean
}

export interface ResolveOptions {
  platform?: NodeJS.Platform
  env?: NodeJS.ProcessEnv
  exists?: (path: string) => boolean
}

/**
 * Does `command` name a path rather than a command to look up?
 *
 * Every helper below resolves with `win32` path semantics on purpose: this whole
 * branch only runs for `platform === 'win32'`, which can be injected — the seam
 * the tests drive. Host-bound `join`/`delimiter`/`isAbsolute` made the injected
 * contract host-dependent (a POSIX host split a Windows PATH on `:`), which is
 * exactly what CI off Windows caught. On Windows the `win32` flavors are the
 * host's own; off Windows they are what this branch has always meant.
 */
function namesAPath(command: string): boolean {
  return command.includes('/') || command.includes('\\') || win32.isAbsolute(command)
}

/** The dirs of a PATH value, in search order. */
function pathDirs(env: NodeJS.ProcessEnv): string[] {
  return (env.PATH ?? env.Path ?? '')
    .split(win32.delimiter)
    .filter((dir) => dir.length > 0)
}

/** The first `dir/name[.ext]` that exists; the bare name is deliberately not probed. */
function searchPath(
  name: string,
  env: NodeJS.ProcessEnv,
  exists: (path: string) => boolean,
): string | null {
  for (const dir of pathDirs(env)) {
    for (const extension of WINDOWS_EXTENSIONS) {
      const candidate = win32.join(dir, `${name}${extension}`)
      if (exists(candidate)) return candidate
    }
  }
  return null
}

/** The first `dir/fileName` that exists, extension included. */
function searchExact(
  fileName: string,
  env: NodeJS.ProcessEnv,
  exists: (path: string) => boolean,
): string | null {
  for (const dir of pathDirs(env)) {
    const candidate = win32.join(dir, fileName)
    if (exists(candidate)) return candidate
  }
  return null
}

/** `cmd.exe`, as the platform itself spells it. */
function comspec(env: NodeJS.ProcessEnv): string {
  return env.ComSpec ?? env.COMSPEC ?? win32.join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'cmd.exe')
}

/**
 * The file + argv to hand `spawn` for `command`. Non-Windows returns the input
 * untouched; Windows rewrites only the cases `spawn` cannot start.
 */
export function resolveAgentSpawn(
  command: string,
  args: string[],
  { platform = process.platform, env = process.env, exists = existsSync }: ResolveOptions = {},
): AgentSpawnPlan {
  if (platform !== 'win32') return { file: command, args }
  // Already a native executable: nothing to resolve.
  if (/\.(exe|com)$/i.test(command)) return { file: command, args }

  let resolved: string | null
  if (namesAPath(command)) {
    // The caller named a path; only rewrite it if it is a batch shim that exists.
    resolved = exists(command) ? command : null
  } else if (/\.(cmd|bat)$/i.test(command)) {
    resolved = searchExact(command, env, exists)
  } else {
    resolved = searchPath(command, env, exists)
  }
  if (!resolved) return { file: command, args }
  if (!/\.(cmd|bat)$/i.test(resolved)) return { file: resolved, args }

  // A batch shim: only safe through cmd.exe, and only without argv.
  if (args.length > 0) return { file: command, args }
  return {
    file: comspec(env),
    args: ['/d', '/s', '/c', `""${resolved}""`],
    verbatim: true,
  }
}
