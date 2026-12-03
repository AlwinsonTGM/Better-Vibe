import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  STAGE_DEFAULT,
  STAGE_EDGE_MARGIN,
  STAGE_STORAGE_PREFIX,
  clampStagePlacement,
  parseStageState,
  readStageState,
  setStageState,
  stageStorageKey,
  subscribeStageState,
  writeStageState,
  type StageBounds,
  type StageSlot,
  type StageState,
  type StageStorage,
} from './stage-store'

/**
 * The context stage placement: renderer-only display state over an injected storage seam,
 * one record PER SLOT (split view mounts two conversations — a shared placement would stack
 * two floating stages on the same spot). The tests cover the docked default, the parse's
 * tolerance of absent/tampered/truncated payloads, the clamp that keeps a floating stage on
 * screen across window resizes, and the live per-slot round trip the stage itself relies on.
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
  it('keys one record per slot, so split view never shares a placement', () => {
    expect(stageStorageKey(0)).toBe(`${STAGE_STORAGE_PREFIX}0`)
    expect(stageStorageKey(1)).toBe(`${STAGE_STORAGE_PREFIX}1`)
    expect(stageStorageKey('side')).toBe(`${STAGE_STORAGE_PREFIX}side`)
  })

  it('defaults to docked and expanded when the key is absent', () => {
    expect(readStageState(fakeStorage(), 0)).toEqual(STAGE_DEFAULT)
    expect(parseStageState(null)).toEqual(STAGE_DEFAULT)
  })

  it('round-trips a floating, collapsed stage through the storage seam', () => {
    const state: StageState = { placement: { x: 240, y: 96 }, collapsed: true }
    const storage = fakeStorage()
    writeStageState(storage, 1, state)
    expect(readStageState(storage, 1)).toEqual(state)
  })

  it('falls back to docked on a tampered payload, keeping the parse on the read path', () => {
    const key = stageStorageKey(0)
    for (const bad of ['', 'not json', '{"placement":"left"}', '{"placement":{"x":"left","y":2}}', '{"placement":{"x":null,"y":2}}', '{']) {
      expect(parseStageState(bad)).toEqual(STAGE_DEFAULT)
      expect(readStageState(fakeStorage({ [key]: bad }), 0)).toEqual(STAGE_DEFAULT)
    }
  })

  it('treats a non-finite placement coordinate as docked rather than pinning the stage at Infinity', () => {
    expect(parseStageState('{"placement":{"x":1e999,"y":2}}')).toEqual(STAGE_DEFAULT)
    expect(parseStageState('{"collapsed":true}')).toEqual({ placement: null, collapsed: true })
  })

  it('clamps every edge inside the viewport with the margin kept', () => {
    const bounds: StageBounds = { viewportWidth: 1000, viewportHeight: 800, stageWidth: 120, stageHeight: 200 }
    expect(clampStagePlacement({ x: -500, y: -500 }, bounds)).toEqual({ x: STAGE_EDGE_MARGIN, y: STAGE_EDGE_MARGIN })
    expect(clampStagePlacement({ x: 9999, y: 9999 }, bounds)).toEqual({ x: 872, y: 592 })
    expect(clampStagePlacement({ x: 300, y: 300 }, bounds)).toEqual({ x: 300, y: 300 })
  })

  it('keeps at least the margin reachable when the viewport is smaller than the stage', () => {
    const bounds: StageBounds = { viewportWidth: 60, viewportHeight: 40, stageWidth: 120, stageHeight: 200 }
    expect(clampStagePlacement({ x: 300, y: 300 }, bounds)).toEqual({ x: STAGE_EDGE_MARGIN, y: STAGE_EDGE_MARGIN })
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
    expect(() => writeStageState(throwing, 0, { placement: { x: 1, y: 1 }, collapsed: true })).not.toThrow()
    expect(readStageState(null, 'side')).toEqual(STAGE_DEFAULT)
    error.mockRestore()
  })

  it('keeps the live round trip per slot — one slot drags, the other stays docked', () => {
    const storage = fakeStorage()
    const seen: StageState[] = []
    const slot0 = subscribeStageState(0, () => seen.push(readStageState(storage, 0)))
    const slot1 = subscribeStageState(1, () => seen.push(readStageState(storage, 1)))

    setStageState(storage, 0, { placement: { x: 40, y: 40 }, collapsed: false })
    expect(readStageState(storage, 0)).toEqual({ placement: { x: 40, y: 40 }, collapsed: false })
    expect(readStageState(storage, 1)).toEqual(STAGE_DEFAULT)
    expect(seen).toHaveLength(1)

    setStageState(storage, 1, { placement: null, collapsed: true })
    expect(readStageState(storage, 1)).toEqual({ placement: null, collapsed: true })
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
