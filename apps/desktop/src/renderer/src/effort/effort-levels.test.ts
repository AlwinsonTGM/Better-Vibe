import { describe, expect, it } from 'vitest'
import type { ModelCatalogEntry } from '../../../shared/ipc'
import {
  buildEffortLevels,
  currentEffortLabel,
  effortCaption,
  effortLabel,
  modelEffortLevels,
} from './effort-levels'

/** The exact `thinking` select vibe-acp 3.1.5 advertises (probed live). */
const SESSION_OPTIONS = [
  { value: 'low', name: 'Low' },
  { value: 'medium', name: 'Medium' },
  { value: 'high', name: 'High' },
]

function entry(overrides: Partial<ModelCatalogEntry> & { modelId: string }): ModelCatalogEntry {
  return {
    aliases: [],
    displayName: null,
    contextWindow: null,
    publisher: null,
    reasoning: [],
    ...overrides,
  }
}

describe('effortLabel', () => {
  it('title-cases a bare value', () => {
    expect(effortLabel('low')).toBe('Low')
    expect(effortLabel('medium')).toBe('Medium')
  })

  it('names the compound levels the donor ladder uses', () => {
    expect(effortLabel('xhigh')).toBe('Extra high')
    expect(effortLabel('minimal')).toBe('Minimal')
    expect(effortLabel('XHIGH')).toBe('Extra high')
  })

  it('leaves an empty value empty', () => {
    expect(effortLabel('')).toBe('')
  })
})

describe('buildEffortLevels', () => {
  it('keeps the session order — the advertised order IS the ladder', () => {
    const levels = buildEffortLevels(SESSION_OPTIONS, 'medium')
    expect(levels.map((level) => level.value)).toEqual(['low', 'medium', 'high'])
    expect(levels.map((level) => level.rank)).toEqual([0, 1, 2])
  })

  it('uses the agent’s own names, falling back to a readable value', () => {
    const levels = buildEffortLevels(
      [{ value: 'low' }, { value: 'high', name: 'Deep thought' }],
      'low',
    )
    expect(levels.map((level) => level.label)).toEqual(['Low', 'Deep thought'])
  })

  it('marks exactly the current level', () => {
    const levels = buildEffortLevels(SESSION_OPTIONS, 'high')
    expect(levels.map((level) => level.current)).toEqual([false, false, true])
  })

  it('marks nothing when the current value is not in the advertised list', () => {
    // An agent that changed its ladder mid-session, or a value set out of band.
    const levels = buildEffortLevels(SESSION_OPTIONS, 'max')
    expect(levels.every((level) => !level.current)).toBe(true)
  })

  it('claims nothing about model support when the catalogue says nothing', () => {
    for (const levels of [
      buildEffortLevels(SESSION_OPTIONS, 'medium'),
      buildEffortLevels(SESSION_OPTIONS, 'medium', []),
    ]) {
      expect(levels.map((level) => level.supported)).toEqual([null, null, null])
    }
  })

  it('annotates the levels the current model’s entry does not list', () => {
    // A session advertising the whole ladder against a model that takes fewer.
    const advertised = ['off', 'low', 'medium', 'high', 'xhigh', 'max'].map((value) => ({ value }))
    const levels = buildEffortLevels(advertised, 'low', ['low', 'high', 'max'])
    expect(levels.map((level) => level.supported)).toEqual([
      false,
      true,
      false,
      true,
      false,
      true,
    ])
    // Still every advertised level: the session's list decides what is pickable.
    expect(levels).toHaveLength(6)
  })

  it('compares model levels case-insensitively', () => {
    const levels = buildEffortLevels(SESSION_OPTIONS, 'high', ['LOW', 'High'])
    expect(levels.map((level) => level.supported)).toEqual([true, false, true])
  })

  it('does not mutate the session’s options', () => {
    const options = SESSION_OPTIONS.map((option) => ({ ...option }))
    buildEffortLevels(options, 'low', ['low'])
    expect(options).toEqual(SESSION_OPTIONS)
  })

  it('returns no rows for a session that advertises no levels', () => {
    expect(buildEffortLevels([], 'medium')).toEqual([])
  })
})

describe('currentEffortLabel', () => {
  it('prefers the agent’s name for the current level', () => {
    expect(currentEffortLabel([{ value: 'high', name: 'Deep thought' }], 'high')).toBe(
      'Deep thought',
    )
  })

  it('falls back to a readable value the list does not contain', () => {
    expect(currentEffortLabel(SESSION_OPTIONS, 'xhigh')).toBe('Extra high')
  })

  it('shows an em dash when there is no current value', () => {
    expect(currentEffortLabel(SESSION_OPTIONS, '')).toBe('—')
  })
})

describe('modelEffortLevels', () => {
  const catalog = [
    entry({
      modelId: 'mistral-large-4-0',
      reasoning: ['low', 'high', 'max'],
    }),
    entry({
      modelId: 'deepseek-v4-1-flash-1017',
      aliases: ['deepseek-flash'],
      reasoning: ['low', 'medium', 'high'],
    }),
    entry({ modelId: 'unknown-levels' }),
  ]

  it('reads the model’s own levels from the catalogue', () => {
    expect(modelEffortLevels(catalog, 'mistral-large-4-0')).toEqual(['low', 'high', 'max'])
  })

  it('resolves a session alias to its catalogue entry', () => {
    // The session's option value is the config.toml alias, not the catalogue id.
    expect(modelEffortLevels(catalog, 'deepseek-flash')).toEqual(['low', 'medium', 'high'])
  })

  it('reports nothing when the entry carries no levels', () => {
    expect(modelEffortLevels(catalog, 'unknown-levels')).toBeNull()
  })

  it('reports nothing for a model the catalogue has never seen', () => {
    expect(modelEffortLevels(catalog, 'local-model')).toBeNull()
    expect(modelEffortLevels([], 'mistral-large-4-0')).toBeNull()
  })

  it('reports nothing without a session model', () => {
    expect(modelEffortLevels(catalog, null)).toBeNull()
  })
})

describe('effortCaption', () => {
  it('joins the model’s own levels when they are known', () => {
    expect(effortCaption(['low', 'high', 'max'])).toBe('low · high · max')
  })

  it('falls back to the session’s list when the catalogue says nothing', () => {
    expect(effortCaption(null)).toBe('session levels')
  })
})
