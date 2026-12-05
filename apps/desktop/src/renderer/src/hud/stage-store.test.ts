import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  STAGE_DEFAULT,
  STAGE_STORAGE_PREFIX,
  parseStageState,
  readStageState,
  setStageState,
  stageStorageKey,
  subscribeStageState,
  writeStageState,
  type StageSlot,
  type StageState,
  type StageStorage,
} from './stage-store'

/**
 * The context stage collapse: renderer-only display state over an injected storage seam,
 * one record PER SLOT (split view mounts two conversations — a shared record would let
 * one pane's collapse flip the other's reading). The tests cover the expanded default,
 * the parse's tolerance of absent/tampered/truncated payloads (including the retired
 * floating `placement` field, which must not resurrect a floating stage), and the live
 * per-slot round trip the stage itself relies on.
 */

function fakeStorage(seed: Record<string, string> = {}): StageStorage & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed))
  return {
    map,
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

beforeEach(() => {
  // The live value is module state (as with the species store); reset every slot per test.
  for (const slot of [0, 1, 'side'] as const) setStageState(fakeStorage(), slot, STAGE_DEFAULT)
})

describe('stage-store', () => {
  it('keys one record per slot, so split view never shares a collapse', () => {
    expect(stageStorageKey(0)).toBe(`${STAGE_STORAGE_PREFIX}0`)
    expect(stageStorageKey(1)).toBe(`${STAGE_STORAGE_PREFIX}1`)
    expect(stageStorageKey('side')).toBe(`${STAGE_STORAGE_PREFIX}side`)
  })

  it('defaults to expanded when the key is absent', () => {
    expect(readStageState(fakeStorage(), 0)).toEqual(STAGE_DEFAULT)
    expect(parseStageState(null)).toEqual(STAGE_DEFAULT)
  })

  it('round-trips a collapsed stage through the storage seam', () => {
    const state: StageState = { collapsed: true }
    const storage = fakeStorage()
    writeStageState(storage, 1, state)
    expect(readStageState(storage, 1)).toEqual(state)
  })

  it('drops the retired floating placement but keeps the collapse it rode with', () => {
    const legacy = JSON.stringify({ placement: { x: 240, y: 96 }, collapsed: true })
    expect(parseStageState(legacy)).toEqual({ collapsed: true })
    const docked = JSON.stringify({ placement: null, collapsed: false })
    expect(parseStageState(docked)).toEqual(STAGE_DEFAULT)
  })

  it('falls back to expanded on a tampered payload, keeping the parse on the read path', () => {
    const key = stageStorageKey(0)
    for (const bad of ['', 'not json', '{"collapsed":"yes"}', '[1,2]', '{']) {
      expect(parseStageState(bad)).toEqual(STAGE_DEFAULT)
      expect(readStageState(fakeStorage({ [key]: bad }), 0)).toEqual(STAGE_DEFAULT)
    }
  })

  it('survives a throwing storage seam — reads default, writes swallow', () => {
    const throwing = {
      getItem: () => {
        throw new Error('partitioned')
      },
      setItem: () => {
        throw new Error('partitioned')
      },
    }
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(readStageState(throwing, 0)).toEqual(STAGE_DEFAULT)
    expect(() => writeStageState(throwing, 0, { collapsed: true })).not.toThrow()
    expect(readStageState(null, 'side')).toEqual(STAGE_DEFAULT)
    error.mockRestore()
  })

  it('keeps the live round trip per slot — one slot collapses, the other stays expanded', () => {
    const storage = fakeStorage()
    const seen: StageState[] = []
    const slot0 = subscribeStageState(0, () => seen.push(readStageState(storage, 0)))
    const slot1 = subscribeStageState(1, () => seen.push(readStageState(storage, 1)))

    setStageState(storage, 0, { collapsed: true })
    expect(readStageState(storage, 0)).toEqual({ collapsed: true })
    expect(readStageState(storage, 1)).toEqual(STAGE_DEFAULT)
    expect(seen).toHaveLength(1)

    setStageState(storage, 1, { collapsed: true })
    expect(readStageState(storage, 1)).toEqual({ collapsed: true })
    expect(seen).toHaveLength(2)

    slot0()
    slot1()
    setStageState(storage, 0, STAGE_DEFAULT)
    expect(seen).toHaveLength(2)
  })

  it('names every slot the stage can belong to', () => {
    const slots: readonly StageSlot[] = [0, 1, 'side']
    expect(slots).toHaveLength(3)
  })
})
