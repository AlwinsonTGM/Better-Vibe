import { describe, it, expect } from 'vitest'
import {
  WORKSPACE_MODEL_PICK_STORAGE_KEY,
  getWorkspaceModelPick,
  modelPickToSeed,
  setWorkspaceModelPick,
  type WorkspaceModelPickStorage,
} from './workspace-model-pick'
import type { ThreadConfigAxis } from '../../../shared/ipc'

/**
 * Per-Workspace last-CONFIRMED model pick (v2's closing residue: "a model pick doesn't
 * survive restart"): ONE axis of the #72 selection cache lifted to localStorage, so a
 * fresh mint/resume after a restart inherits the pick as intent. Pure over an injected
 * storage seam — here a Map-backed fake covers the round-trip, per-Workspace isolation,
 * the never-throw tolerance paths, and the seed decision's deference to an existing
 * intent.
 */

/** A Map-backed fake satisfying the injected `WorkspaceModelPickStorage` seam. */
function fakeStorage(): WorkspaceModelPickStorage & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => {
      map.set(k, v)
    },
    removeItem: (k) => {
      map.delete(k)
    },
  }
}

describe('get / set round-trip', () => {
  it('stores and reads back a Workspace pick keyed by its key', () => {
    const storage = fakeStorage()
    setWorkspaceModelPick(storage, 'ws-1', 'mistral-medium')
    expect(getWorkspaceModelPick(storage, 'ws-1')).toBe('mistral-medium')
  })

  it('patches one Workspace without touching another', () => {
    const storage = fakeStorage()
    setWorkspaceModelPick(storage, 'ws-1', 'mistral-medium')
    setWorkspaceModelPick(storage, 'ws-2', 'mistral-small')
    setWorkspaceModelPick(storage, 'ws-1', 'mistral-large')
    expect(getWorkspaceModelPick(storage, 'ws-1')).toBe('mistral-large')
    expect(getWorkspaceModelPick(storage, 'ws-2')).toBe('mistral-small')
  })

  it('returns null for an absent Workspace', () => {
    expect(getWorkspaceModelPick(fakeStorage(), 'ws-1')).toBeNull()
  })

  it('returns null for an empty-string pick rather than a falsy-but-string value', () => {
    const storage = fakeStorage()
    // A tampered / corrupt entry must degrade to "no pick", never seed an empty modelId
    // (which would fire a doomed setter at the next bind).
    storage.map.set(WORKSPACE_MODEL_PICK_STORAGE_KEY, JSON.stringify({ 'ws-1': '' }))
    expect(getWorkspaceModelPick(storage, 'ws-1')).toBeNull()
  })
})

describe('tolerance — reading never throws into a render', () => {
  it('answers null for an unavailable storage', () => {
    expect(getWorkspaceModelPick(null, 'ws-1')).toBeNull()
  })

  it('answers null when getItem throws (quota / security)', () => {
    const storage: WorkspaceModelPickStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    }
    expect(getWorkspaceModelPick(storage, 'ws-1')).toBeNull()
  })

  it('answers null for an unparseable blob', () => {
    const storage = fakeStorage()
    storage.map.set(WORKSPACE_MODEL_PICK_STORAGE_KEY, '{not json')
    expect(getWorkspaceModelPick(storage, 'ws-1')).toBeNull()
  })

  it('answers null for a non-object blob (an array / a bare string)', () => {
    const storage = fakeStorage()
    storage.map.set(WORKSPACE_MODEL_PICK_STORAGE_KEY, '"mistral-large"')
    expect(getWorkspaceModelPick(storage, 'ws-1')).toBeNull()
    storage.map.set(WORKSPACE_MODEL_PICK_STORAGE_KEY, '["ws-1"]')
    expect(getWorkspaceModelPick(storage, 'ws-1')).toBeNull()
  })

  it('answers null for a non-string entry', () => {
    const storage = fakeStorage()
    storage.map.set(WORKSPACE_MODEL_PICK_STORAGE_KEY, JSON.stringify({ 'ws-1': 42 }))
    expect(getWorkspaceModelPick(storage, 'ws-1')).toBeNull()
  })
})

describe('tolerance — writing never throws from a confirmed pick', () => {
  it('is a silent no-op for an unavailable storage', () => {
    expect(() => setWorkspaceModelPick(null, 'ws-1', 'mistral-large')).not.toThrow()
  })

  it('swallows a setItem exception (quota / security)', () => {
    const storage: WorkspaceModelPickStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => undefined,
    }
    expect(() => setWorkspaceModelPick(storage, 'ws-1', 'mistral-large')).not.toThrow()
  })

  it('overwrites the blob in place, not per key', () => {
    // The map is stored as ONE JSON blob under ONE key: a second Workspace's write
    // rewrites the whole blob — assert the first Workspace's pick still round-trips
    // through it (the read-modify-write must not drop sibling entries).
    const storage = fakeStorage()
    setWorkspaceModelPick(storage, 'ws-1', 'mistral-large')
    setWorkspaceModelPick(storage, 'ws-2', 'mistral-small')
    expect(getWorkspaceModelPick(storage, 'ws-1')).toBe('mistral-large')
  })
})

describe('modelPickToSeed — the intent wins over the Workspace memory', () => {
  const pick = 'mistral-large'

  it('seeds the pick for a Thread with no cached intent', () => {
    expect(modelPickToSeed({}, pick)).toBe(pick)
  })

  it('keeps a Thread\'s own cached model pick', () => {
    const selected: Partial<Record<ThreadConfigAxis, string>> = { model: 'mistral-small' }
    expect(modelPickToSeed(selected, pick)).toBeNull()
  })

  it('seeds nothing when the Workspace has no pick', () => {
    expect(modelPickToSeed({}, null)).toBeNull()
  })

  it('leaves other axes alone — a cached Mode/Effort does not block a model seed', () => {
    const selected: Partial<Record<ThreadConfigAxis, string>> = { mode: 'plan' }
    expect(modelPickToSeed(selected, pick)).toBe(pick)
  })
})
