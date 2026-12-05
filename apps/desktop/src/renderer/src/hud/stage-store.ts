import { useSyncExternalStore } from 'react'

/**
 * Context stage collapse store — whether the vial + companion HUD shows the big
 * tube or the compact one-line reading (V5, prism-v2).
 *
 * The stage is the vial and the pixel companion as ONE unit, docked in the flow
 * above the Composer exactly where the two always lived. The floating placement
 * (drag-to-undock, per-slot persisted spot) shipped in V5 and was removed: it
 * restored offscreen on smaller viewports, its body portal stayed over the
 * new-session screen after its conversation hid, and its pin could land where
 * no pointer could reach. The collapse toggle stays, per pane slot.
 *
 * Same shape as the companion species store (`companions/companions-store.ts`): a
 * pure read/write pair over an INJECTED storage seam (tests pass a fake; render
 * code passes `window.localStorage`), plus the live subscribed value the stage
 * reads. Per SLOT, because split view mounts two conversations (and the side
 * panel a third).
 */

/**
 * Which conversation column a stage belongs to. `0`/`1` are the split-view slots
 * (`ConnectedWorkspace`'s panes, left to right); `'side'` is the side-thread panel.
 * Never a thread id: a slot's choice should survive switching threads in place.
 */
export type StageSlot = 0 | 1 | 'side'

/** The whole persisted state of one slot's stage. */
export interface StageState {
  /** Whether the big tube is collapsed to the compact reading. */
  collapsed: boolean
}

/** Expanded — what a fresh install, a tampered key, and a legacy floating record all fall back to. */
export const STAGE_DEFAULT: StageState = { collapsed: false }

/** The prefix every slot's key hangs off. */
export const STAGE_STORAGE_PREFIX = 'better-vibe:context-stage:v1:'

/** The slice of the Web Storage API we depend on — `window.localStorage` satisfies it. */
export interface StageStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** One slot's key: `better-vibe:context-stage:v1:0` and friends. */
export function stageStorageKey(slot: StageSlot): string {
  return `${STAGE_STORAGE_PREFIX}${slot}`
}

/** A stored value parsed to a stage state, defaulting on anything malformed. */
export function parseStageState(raw: string | null): StageState {
  if (!raw) return STAGE_DEFAULT
  try {
    const value = JSON.parse(raw) as Record<string, unknown>
    // `placement` is the retired floating record; still-persisted old payloads
    // keep their `collapsed` and drop the rest.
    return { collapsed: value.collapsed === true }
  } catch {
    return STAGE_DEFAULT
  }
}

/** Read one slot's persisted state, defaulting when the store is absent or broken. */
export function readStageState(storage: StageStorage | null, slot: StageSlot): StageState {
  if (!storage) return STAGE_DEFAULT
  try {
    return parseStageState(storage.getItem(stageStorageKey(slot)))
  } catch (error) {
    console.error('[hud] failed to read context stage state:', error)
    return STAGE_DEFAULT
  }
}

/** Persist one slot's state; best-effort so a storage failure never blocks a toggle. */
export function writeStageState(storage: StageStorage | null, slot: StageSlot, state: StageState): void {
  if (!storage) return
  try {
    storage.setItem(stageStorageKey(slot), JSON.stringify(state))
  } catch (error) {
    console.error('[hud] failed to persist context stage state:', error)
  }
}

/** `window.localStorage`, or null where there is no window (tests, SSR). */
function hostStorage(): StageStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    // A hardened/partitioned renderer can throw on the accessor itself.
    return null
  }
}

const listeners: Record<string, Set<() => void>> = {}
const current: Record<string, StageState | null> = {}

/** The live state of one slot. Lazily seeded from storage on first read. */
export function getStageState(slot: StageSlot): StageState {
  const key = String(slot)
  if (current[key] === undefined || current[key] === null) {
    current[key] = readStageState(hostStorage(), slot)
  }
  return current[key] as StageState
}

export function subscribeStageState(slot: StageSlot, listener: () => void): () => void {
  const key = String(slot)
  const set = listeners[key] ?? (listeners[key] = new Set())
  set.add(listener)
  return () => {
    set.delete(listener)
  }
}

/** Update one slot: repaint every subscriber and persist the choice. */
export function setStageState(storage: StageStorage | null, slot: StageSlot, state: StageState): void {
  current[String(slot)] = state
  writeStageState(storage, slot, state)
  for (const listener of listeners[String(slot)] ?? []) listener()
}

/**
 * Stable per-slot subscribe/get pairs for `useSyncExternalStore`: the hook compares
 * function identity, so binding per render (a fresh closure every time) would tear the
 * subscription down and re-arm it on every render.
 */
const subscribeThunks = new Map<string, (listener: () => void) => () => void>()
const getThunks = new Map<string, () => StageState>()

function subscribeFor(slot: StageSlot): (listener: () => void) => () => void {
  const key = String(slot)
  let thunk = subscribeThunks.get(key)
  if (!thunk) {
    thunk = (listener: () => void): (() => void) => subscribeStageState(slot, listener)
    subscribeThunks.set(key, thunk)
  }
  return thunk
}

function getFor(slot: StageSlot): () => StageState {
  const key = String(slot)
  let thunk = getThunks.get(key)
  if (!thunk) {
    thunk = (): StageState => getStageState(slot)
    getThunks.set(key, thunk)
  }
  return thunk
}

/** The live stage state in React — the stage reads its slot this way. */
export function useStageState(slot: StageSlot): StageState {
  return useSyncExternalStore(subscribeFor(slot), getFor(slot))
}
