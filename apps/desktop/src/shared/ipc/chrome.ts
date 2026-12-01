/**
 * Window-chrome domain of the shared IPC contract (v2, V1): the frameless window's
 * minimize / maximize-toggle / close commands, the maximize-state the custom bar's
 * window controls render from, and the current git branch the branch chip shows.
 *
 * The OS frame is gone (`frame: false`), so these three commands are the ONLY way the
 * window can be moved out of the way — they are deliberately send-only (nothing to
 * await) except the state read, and every handler resolves the window from
 * `event.sender` rather than trusting an id from the renderer.
 *
 * Keep this file free of Node/DOM imports so both sides can consume it.
 */

/** The chrome channel entries, merged into the single `IPC` const in `./index`. */
export const chromeChannels = {
  /** Renderer -> main: minimize the sender's window (fire-and-forget). */
  windowMinimize: 'window:minimize',
  /** Renderer -> main: toggle the sender's window between maximized and restored. */
  windowToggleMaximize: 'window:toggle-maximize',
  /** Renderer -> main: close the sender's window. */
  windowClose: 'window:close',
  /**
   * Renderer -> main: read the current window state. The bar asks once on mount so its
   * maximize/restore glyph is right immediately, then follows `windowState` pushes.
   */
  windowStateGet: 'window:state-get',
  /** Main -> renderer: the window's maximize / full-screen state changed — see {@link ChromeWindowState}. */
  windowState: 'window:state',
  /**
   * Renderer -> main: read the git branch (+ upstream) of a Workspace directory for the
   * chrome bar's branch chip. Never throws: a non-repo / missing-git Workspace resolves
   * with `branch: null` so the chip simply hides (see {@link ChromeBranchResult}).
   */
  workspaceGitBranch: 'workspace:git-branch',
} as const

/**
 * What the custom bar's window controls need to know. `maximized` covers BOTH a
 * maximized window and a full-screen one: both make the middle button a "restore"
 * affordance, and neither should render the "maximize" glyph.
 */
export interface ChromeWindowState {
  maximized: boolean
  fullScreen: boolean
}

export interface ChromeBranchArgs {
  /** Absolute path to the Workspace whose branch the chip shows. */
  workspaceDir: string
}

/**
 * The branch chip's payload. `branch` is null whenever there is nothing honest to
 * show — not a git repo, no git installed, a directory that vanished, a read timeout —
 * so the renderer only has ONE reason to hide the chip. `upstream` is the remote
 * tracking ref's short name (the `master` in `feature/prism-v1 → master`), null when
 * the branch has no upstream configured.
 */
export interface ChromeBranchResult {
  branch: string | null
  upstream: string | null
  /** Present when `branch` is null for a reason worth surfacing in the chip's title. */
  error: string | null
}
