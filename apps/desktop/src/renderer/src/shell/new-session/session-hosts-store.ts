import { useSyncExternalStore } from 'react'
import type { HostProbeResult, SessionHostSelection, SshHostInput, SshHostRecord } from '../../../../shared/ipc'

/**
 * The session stage's host selection + the configured SSH hosts (docs/specs/
 * session-stage.md, phase 2), as one store.
 *
 * Why a module store rather than props: the selection is read in TWO places that do not
 * nest — the host chip (which renders the menu and the add-host form) and App's
 * `startChatFromEmptyState` (which needs to know where to start the session when the
 * composer submits). Threading it through `App -> EmptyState -> NewSessionScreen` would be
 * one prop in each direction for state that belongs to neither; the model catalogue took
 * the same route for the same reason (see `model-picker/catalog-store.ts`).
 *
 * Failure policy matches the catalogue's: the list is a nicety, so a failed read leaves
 * it EMPTY rather than surfacing an error, and the selection silently stays `local` —
 * there is nothing to run on and the menu says so. `hostsAdd` is the one call that throws
 * (invalid alias, duplicate-free upsert), because the add-form needs the reason inline.
 */

/** The host kind the stage starts a session on. `local` until the user picks a host. */
let selection: SessionHostSelection = { kind: 'local' }
let hosts: SshHostRecord[] = []
/** The remote directory typed for the selected ssh host. `~` until edited. */
let remoteDir = '~'
let loaded = false
let request: Promise<void> | null = null
const listeners = new Set<() => void>()

/**
 * The CACHED snapshot `useSyncExternalStore` hands back. A `getSnapshot` that builds
 * its object inline returns a NEW reference on every call, and React re-renders
 * forever (it compares snapshots with `Object.is` — this was found as minified
 * React error #185 blanking the whole renderer). One object, rebuilt ONLY in
 * {@link emit} — i.e. when something actually changed.
 */
export interface SessionHostsState {
  hosts: SshHostRecord[]
  selection: SessionHostSelection
  remoteDir: string
  loaded: boolean
}

let snapshot: SessionHostsState = { hosts, selection, remoteDir, loaded }

function emit(): void {
  snapshot = { hosts, selection, remoteDir, loaded }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Read the hosts once per app session; shared in-flight, retried after a failure. */
export function loadHosts(): Promise<void> {
  if (!request) {
    request = window.api
      .hostsList()
      .then((list) => {
        hosts = list
        loaded = true
        // The selected host can disappear (removed here or in another window): fall back to
        // Local rather than leaving the stage pointing at nothing.
        const current = selection
        if (current.kind === 'ssh' && !list.some((host) => host.id === current.hostId)) {
          selection = { kind: 'local' }
        }
        emit()
      })
      .catch(() => {
        request = null
      })
  }
  return request
}

export function getHostsState(): SessionHostsState {
  return snapshot
}

/** The store as a hook — one object, so a component re-renders on any change. */
export function useSessionHosts(): SessionHostsState {
  return useSyncExternalStore(subscribe, getHostsState)
}

/** Pick where the next session runs (the chip's radio group). */
export function selectHost(next: SessionHostSelection): void {
  selection = next.kind === 'ssh' ? { kind: 'ssh', hostId: next.hostId } : { kind: 'local' }
  emit()
}

/** Type a remote directory. Free text on purpose — the path is on the other machine. */
export function setRemoteDir(next: string): void {
  remoteDir = next
  emit()
}

/** Add a host and select it (a host the user just configured is the one they mean). */
export async function addHost(input: SshHostInput): Promise<SshHostRecord> {
  const host = await window.api.hostsAdd(input)
  hosts = hosts.some((existing) => existing.id === host.id)
    ? hosts.map((existing) => (existing.id === host.id ? host : existing))
    : [...hosts, host]
  selection = { kind: 'ssh', hostId: host.id }
  emit()
  return host
}

/** Remove a host (and fall back to Local when it was the selected one). */
export async function removeHost(id: string): Promise<boolean> {
  const removed = await window.api.hostsRemove(id)
  if (!removed) return false
  hosts = hosts.filter((host) => host.id !== id)
  if (selection.kind === 'ssh' && selection.hostId === id) selection = { kind: 'local' }
  emit()
  return true
}

/**
 * Test one host's connection. Explicit only — the add-form's "Test connection" button is
 * the sole caller, because a wrong alias costs a ConnectTimeout and nobody should pay that
 * for opening a menu.
 */
export function probeHost(id: string): Promise<HostProbeResult> {
  return window.api.hostsProbe(id)
}

/** Test seam: reset the module state between renderer tests. */
export function resetSessionHostsForTest(): void {
  selection = { kind: 'local' }
  hosts = []
  remoteDir = '~'
  loaded = false
  request = null
  listeners.clear()
  snapshot = { hosts, selection, remoteDir, loaded }
}

/** A line feed, named so a `split` on it never looks like an escape sequence. */
const NEWLINE = String.fromCharCode(10)

/**
 * Parse the add-form's `KEY=VALUE` lines into a host's `env` record, dropping blanks and
 * `#` comments.
 *
 * Only SPLITS here; the keys are validated main-side (`normalizeHostInput`) because that is
 * what writes them into a remote shell line, and a malformed key must be reported
 * precisely rather than silently dropped on this side.
 */
export function parseEnvLines(text: string): Record<string, string> | undefined {
  const entries: [string, string][] = []
  for (const raw of text.split(NEWLINE)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq > 0) entries.push([line.slice(0, eq).trim(), line.slice(eq + 1).trim()])
  }
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}
