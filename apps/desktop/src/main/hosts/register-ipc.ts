import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import type { HostProbeResult, SshHostInput, SshHostRecord } from '../../shared/ipc'
import { probeHost } from '../acp/ssh-spawn'
import type { HostStore } from './host-store'

/**
 * The session-host IPC handlers (docs/specs/session-stage.md, phase 2): the chip's
 * list/add/remove plus the explicit connection test.
 *
 * Kept as a `registerHostsIpc(deps)` registrar beside its module, like the model
 * catalogue and git groups, so `main/index.ts` stays a wiring list. Every handler is a
 * thin pass-through EXCEPT the probe, which is the only one that touches a network — and
 * it is never called on the user's behalf: the renderer fires it from "Test connection",
 * because a wrong alias costs a ConnectTimeout and nobody should pay that for opening a
 * menu.
 */
export function registerHostsIpc(deps: {
  store: HostStore
  /** Env for the ssh child (the resolved login-shell env in production). */
  env?: () => NodeJS.ProcessEnv
  /** Injected probe (testing). Defaults to the real ssh probe. */
  probe?: (host: SshHostRecord) => Promise<HostProbeResult>
}): void {
  const probe = deps.probe ?? ((host: SshHostRecord) => probeHost(host, { env: deps.env?.() }))

  ipcMain.handle(IPC.hostsList, (): SshHostRecord[] => deps.store.list())

  // Rejects (rather than returning a status) on invalid input: the add-form awaits this
  // call and shows the thrown message inline, so the user learns what is wrong while the
  // form is still open. See `normalizeHostInput` for the rules.
  ipcMain.handle(IPC.hostsAdd, (_event, input: SshHostInput): Promise<SshHostRecord> =>
    deps.store.add(input),
  )

  ipcMain.handle(IPC.hostsRemove, (_event, id: string): Promise<boolean> => deps.store.remove(id))

  ipcMain.handle(IPC.hostsProbe, async (_event, id: string): Promise<HostProbeResult> => {
    const host = deps.store.get(id)
    if (!host) {
      // The renderer holds the list it last fetched; a host removed in another window (or
      // an evicted file) must not turn a button press into an exception.
      return { ok: false, vibeAcpVersion: null, error: 'That host is no longer configured.' }
    }
    return probe(host)
  })
}
