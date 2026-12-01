import { BrowserWindow, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import {
  IPC,
  type ChromeBranchArgs,
  type ChromeBranchResult,
  type ChromeWindowState,
} from '../shared/ipc'
import { readGitBranch } from './git/branch'

/**
 * The frameless window's chrome plumbing (v2, V1).
 *
 * With the OS frame gone there is no title bar left to move, maximize or close the
 * window, so the renderer's custom bar owns those three verbs over IPC. Two rules keep
 * that safe:
 *
 * 1. **The window is always the SENDER's window** — resolved from `event.sender`, never
 *    from an id the renderer sends. A chrome command can therefore never reach a window
 *    it did not come from (and there is nothing to validate or spoof).
 * 2. **Controls are commands (send), state is a read (invoke) + a push.** The bar's
 *    glyph must not lag a click, so minimize/maximize/close are fire-and-forget; the
 *    maximize state the glyph renders from arrives first as a read on mount and then as
 *    `window:state` pushes on every transition.
 */

/** The state the bar's window controls read. Maximized AND full-screen both mean "restore". */
export function chromeWindowState(win: BrowserWindow): ChromeWindowState {
  return { maximized: win.isMaximized() || win.isFullScreen(), fullScreen: win.isFullScreen() }
}

/** The window a chrome IPC event came from — null once it is gone (a late click on close). */
function senderWindow(event: IpcMainEvent | IpcMainInvokeEvent): BrowserWindow | null {
  const win = BrowserWindow.fromWebContents(event.sender)
  return win && !win.isDestroyed() ? win : null
}

/**
 * Push this window's chrome state to its renderer whenever it changes, plus once when
 * the renderer finishes loading (so a window that starts maximized paints the right
 * glyph without asking). Called from `createWindow`, next to the window's other
 * renderer-facing wiring.
 */
export function trackChromeWindowState(win: BrowserWindow): void {
  const push = (): void => {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return
    win.webContents.send(IPC.windowState, chromeWindowState(win))
  }
  // A maximize-then-restore can fire several of these in a row (and a full-screen
  // transition fires un/maximize too), so push each transition rather than diffing:
  // the renderer's setter is idempotent and the payload is two booleans.
  win.on('maximize', push)
  win.on('unmaximize', push)
  win.on('enter-full-screen', push)
  win.on('leave-full-screen', push)
  win.webContents.on('did-finish-load', push)
}

/**
 * Register the chrome IPC handlers (once, from `registerIpc`). `readBranch` is injectable
 * for tests; production passes the real git reader.
 */
export function registerChromeIpc(deps: {
  readBranch?: (workspaceDir: string) => Promise<ChromeBranchResult>
} = {}): void {
  const readBranch = deps.readBranch ?? ((workspaceDir: string) => readGitBranch(workspaceDir))

  ipcMain.on(IPC.windowMinimize, (event) => {
    senderWindow(event)?.minimize()
  })

  ipcMain.on(IPC.windowToggleMaximize, (event) => {
    const win = senderWindow(event)
    if (!win) return
    // Full screen is NOT a maximize: toggling there would leave the window in a state
    // the glyph cannot describe, so leave it alone (Esc / the OS handles it).
    if (win.isFullScreen()) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })

  ipcMain.on(IPC.windowClose, (event) => {
    senderWindow(event)?.close()
  })

  ipcMain.handle(IPC.windowStateGet, (event): ChromeWindowState => {
    const win = senderWindow(event)
    return win ? chromeWindowState(win) : { maximized: false, fullScreen: false }
  })

  ipcMain.handle(IPC.workspaceGitBranch, (_event, args: ChromeBranchArgs): Promise<ChromeBranchResult> => {
    // Guard the untyped boundary: the renderer always sends a string, but a malformed
    // call must not turn into a git exec with `undefined` as its cwd.
    if (typeof args?.workspaceDir !== 'string' || args.workspaceDir.length === 0) {
      return Promise.resolve({ branch: null, upstream: null, error: 'no workspace directory' })
    }
    return readBranch(args.workspaceDir)
  })
}
