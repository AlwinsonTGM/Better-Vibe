import { watch as fsWatch } from 'node:fs'
import { watch as chokidarWatch } from 'chokidar'
import type { Clock, WatchFactory, WatcherLike } from './status-stream'

/**
 * Production wiring for the git status manager (#84) — the real clock + the fs
 * watcher. Kept out of `status-stream.ts` so that module stays dep-free and fully
 * unit-testable (fakes for both), mirroring how the ACP transport injects its spawn.
 */

/** The real timers as a `Clock` (handles are opaque to the manager). */
export const realClock: Clock = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
}

/**
 * Churn and heavy dirs the working-tree watcher must IGNORE (#84): `.git/` (so our own
 * status reads + the agent's commits don't self-trigger — the turn-end refresh covers
 * those deliberately), plus build/dep/vendor/cache dirs whose writes aren't user
 * changes. Matched anywhere in the path (segment-bounded) on both `/` and `\`
 * separators.
 */
const IGNORED =
  /(^|[/\\])(\.git|node_modules|out|dist|_research|\.next|\.turbo|\.cache|build|target|\.venv|venv|__pycache__)([/\\]|$)/

/** Whether a path under a watched Workspace falls inside an ignored directory. */
export function shouldIgnoreWatchedPath(path: string): boolean {
  return IGNORED.test(path)
}

export interface CreateWatchFactoryDeps {
  platform?: NodeJS.Platform
  nativeWatch?: typeof fsWatch
  chokidar?: typeof chokidarWatch
}

function startChokidarWatcher(
  chokidar: typeof chokidarWatch,
  workspaceDir: string,
  onChange: () => void,
): WatcherLike {
  const watcher = chokidar(workspaceDir, {
    ignoreInitial: true,
    ignored: shouldIgnoreWatchedPath,
  })
  watcher.on('all', () => onChange())
  // Swallow watcher errors (a removed dir, an EMFILE) — they must never crash main.
  watcher.on('error', () => {})
  return { close: () => watcher.close() }
}

/**
 * Create a `WatchFactory` that prefers OS-native recursive `fs.watch` on Windows and
 * macOS (one kernel handle, no upfront tree crawl that freezes the Electron main thread
 * on large repos) and falls back to `chokidar` on Linux or when native recursive watch
 * cannot be opened.
 */
export function createWatchFactory(deps: CreateWatchFactoryDeps = {}): WatchFactory {
  const platform = deps.platform ?? process.platform
  const nativeWatch = deps.nativeWatch ?? fsWatch
  const chokidar = deps.chokidar ?? chokidarWatch

  return (workspaceDir, onChange) => {
    if (platform === 'win32' || platform === 'darwin') {
      try {
        const watcher = nativeWatch(workspaceDir, { recursive: true }, (_eventType, filename) => {
          if (typeof filename === 'string' && shouldIgnoreWatchedPath(filename)) return
          onChange()
        })
        // Swallow watcher errors (a removed dir, an EMFILE) — they must never crash main.
        watcher.on('error', () => {})
        return {
          close: () => {
            try {
              watcher.close()
            } catch {
              // already closed
            }
          },
        }
      } catch {
        // Unsupported filesystem or unavailable native recursive watch — fall back to chokidar.
      }
    }
    return startChokidarWatcher(chokidar, workspaceDir, onChange)
  }
}

/** Production `WatchFactory` for `GitStatusManager`. */
export const chokidarWatchFactory: WatchFactory = createWatchFactory()
