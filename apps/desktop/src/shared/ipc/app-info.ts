/**
 * App-identity domain of the shared IPC contract (V4, U2): the two facts the renderer
 * cannot know on its own — the product name `app.setName` pinned and the version the
 * running bundle carries (`app.getVersion()`, i.e. the packaged package.json, not
 * package.json at build time). Settings' About block is the only consumer; it stays a
 * one-shot read because neither value changes while the process lives.
 */
export const appInfoChannels = {
  /** Renderer -> main: the running app's name + version (About block). */
  appInfoGet: 'app-info:get',
} as const

export interface AppInfo {
  /** The display name main pinned (`Better-Vibe`); never Electron's default. */
  name: string
  /** `app.getVersion()` — the packaged bundle's version, e.g. `1.0.0`. */
  version: string
}
