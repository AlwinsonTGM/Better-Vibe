import { useSyncExternalStore } from 'react'

/**
 * Context stage placement store — where the vial + companion HUD floats (V5, prism-v2).
 *
 * The stage is the vial and the pixel companion as ONE draggable unit: docked (the
 * default) it sits in the flow above the Composer exactly where the two always did;
 * dragged, it becomes a fixed-position glass panel and the placement persists. The
 * collapse toggle (on the stage itself) swaps the big tube for a compact one-line
 * reading, so the big context display is the user's call, per pane.
 *
 * Same shape as the companion species store (`companions/companions-store.ts`): a pure
 * read/write pair over an INJECTED storage seam (tests pass a fake; render code passes
 * `window.localStorage`), plus the live subscribed value the stage reads. One refinement
 * the species never needed: the placement is PER SLOT, because split view mounts two
 * conversations (and the side panel a third) — a single shared placement would stack
 * two floating stages on the same spot.
 */

/**
 * Which conversation column a stage belongs to. `0`/`1` are the split-view slots
 * (`ConnectedWorkspace`'s panes, left to right); `'side'` is the side-thread panel.
 * Never a thread id: a slot's placement should survive switching threads in place.
 */
export type StageSlot = 0 | 1 | 'side'

/** A floating placement: the fixed-position top-left corner, in CSS px. */
export interface StagePlacement {
  x: number
  y: number
}

/** The whole persisted state of one slot's stage. */
export interface StageState {
  /** `null` = docked above the Composer (the default, and what double-dragging returns to). */
  placement: StagePlacement | null
  /** Whether the big tube is collapsed to the compact reading. */
  collapsed: boolean
}

/** Docked and expanded — what a fresh install and a tampered key both fall back to. */
export const STAGE_DEFAULT: StageState = { placement: null, collapsed: false }

/** The prefix every slot's key hangs off. */
export const STAGE_STORAGE_PREFIX = 'better-vibe:context-stage:v1:'

/** How many px of the stage always stay on screen when clamping. */
export const STAGE_EDGE_MARGIN = 8

/** The slice of the Web Storage API we depend on — `window.localStorage` satisfies it. */
export interface StageStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** One slot's key: `better-vibe:context-stage:v1:0` and friends. */
export function stageStorageKey(slot: StageSlot): string {
  return `${STAGE_STORAGE_PREFIX}${slot}`
}

/** A finite non-negative pair is a placement; anything else is not. */
function isStagePlacement(value: unknown): value is StagePlacement {
  if (typeof value !== 'object' || value === null) return false
  const { x, y } = value as Record<string, unknown>
  return typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)
}

/** A stored value parsed to a stage state, defaulting on anything malformed. */
export function parseStageState(raw: string | null): StageState {
  if (!raw) return STAGE_DEFAULT
  try {
    const value = JSON.parse(raw) as Record<string, unknown>
    const placement = value.placement
    return {
      placement: isStagePlacement(placement) ? { x: placement.x, y: placement.y } : null,
      collapsed: value.collapsed === true,
    }
  } catch {
    return STAGE_DEFAULT
  }
}

/** A viewport and the stage's own box, as the clamp needs them. */
export interface StageBounds {
  viewportWidth: number
  viewportHeight: number
  stageWidth: number
  stageHeight: number
}

/**
 * Keep a floating stage fully on screen: every edge at least `STAGE_EDGE_MARGIN` inside
 * the viewport. The viewport can shrink (window resize) or grow under a restored
 * placement, so this runs on read-back, on commit, and on resize — a placement that
 * walked off screen is pulled back, never lost.
 */
export function clampStagePlacement(
  placement: StagePlacement,
  bounds: StageBounds,
): StagePlacement {
  const { viewportWidth, viewportHeight, stageWidth, stageHeight } = bounds
  const maxX = Math.max(STAGE_EDGE_MARGIN, viewportWidth - stageWidth - STAGE_EDGE_MARGIN)
  const maxY = Math.max(STAGE_EDGE_MARGIN, viewportHeight - stageHeight - STAGE_EDGE_MARGIN)
  return {
    x: Math.min(Math.max(placement.x, STAGE_EDGE_MARGIN), maxX),
    y: Math.min(Math.max(placement.y, STAGE_EDGE_MARGIN), maxY),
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

/** Persist one slot's state; best-effort so a storage failure never blocks a drag. */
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
