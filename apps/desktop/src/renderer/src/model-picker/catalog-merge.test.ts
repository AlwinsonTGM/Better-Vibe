import { describe, expect, it } from 'vitest'
import type { ModelCatalogEntry, ThreadModels } from '../../../shared/ipc'
import {
  buildPickerModels,
  contextWindowFor,
  describeContextWindow,
  findEntry,
  formatContextWindow,
} from './catalog-merge'

/** The session's advertised option list, as `extractThreadControls` produces it. */
const SESSION: ThreadModels = {
  currentModelId: 'zai-glm-5-3',
  availableModels: [
    { modelId: 'mistral-large-4-0', name: 'Mistral Large 4' },
    { modelId: 'zai-glm-5-3', name: 'GLM 5.3 (Mistral Hosted)' },
    { modelId: 'deepseek-flash', name: 'DeepSeek V4.1 Flash 1017' },
    { modelId: 'local-gemma', name: 'Local Gemma' },
  ],
}

/**
 * The session this installer's `vibe-acp` 3.1.5 actually advertises: the DeepSeek model
 * arrives TWICE, once by catalogue id and once by its `config.toml` alias.
 */
const DUPLICATED_SESSION: ThreadModels = {
  currentModelId: 'deepseek-v4-1-flash-1017',
  availableModels: [
    { modelId: 'deepseek-v4-1-flash-1017', name: 'DeepSeek V4.1 Flash (Mistral Hosted)' },
    { modelId: 'deepseek-flash', name: 'DeepSeek V4.1 Flash 1017' },
  ],
}

const CATALOG: ModelCatalogEntry[] = [
  {
    modelId: 'mistral-large-4-0',
    aliases: ['mistral-large-4'],
    displayName: 'Mistral Large 4',
    contextWindow: 1_048_576,
    publisher: 'mistral',
    reasoning: ['low', 'medium', 'high'],
  },
  {
    // The catalogue id and the session's option value differ — the ALIAS is the join.
    modelId: 'deepseek-v4-1-flash-1017',
    aliases: ['deepseek-flash'],
    displayName: 'DeepSeek V4.1 Flash (Mistral Hosted)',
    contextWindow: 1_048_576,
    publisher: 'deepseek',
    reasoning: ['none', 'low', 'high', 'max'],
  },
]

describe('findEntry', () => {
  it('resolves by id or by alias', () => {
    expect(findEntry(CATALOG, 'mistral-large-4-0')?.publisher).toBe('mistral')
    expect(findEntry(CATALOG, 'deepseek-flash')?.publisher).toBe('deepseek')
    expect(findEntry(CATALOG, 'not-in-catalogue')).toBeNull()
  })
})

describe('contextWindowFor', () => {
  it('is the vial fallback: the active model’s configured maximum, else null', () => {
    expect(contextWindowFor(CATALOG, 'mistral-large-4-0')).toBe(1_048_576)
    // The session advertises the alias; the catalogue entry still answers.
    expect(contextWindowFor(CATALOG, 'deepseek-flash')).toBe(1_048_576)
    expect(contextWindowFor(CATALOG, 'local-gemma')).toBeNull()
    expect(contextWindowFor(CATALOG, null)).toBeNull()
  })
})

describe('buildPickerModels', () => {
  it('keeps the session list and order, captioning from the catalogue', () => {
    const models = buildPickerModels(SESSION, CATALOG)
    expect(models.map((m) => m.id)).toEqual([
      'mistral-large-4-0',
      'zai-glm-5-3',
      'deepseek-flash',
      'local-gemma',
    ])
    expect(models[0].contextWindow).toBe(1_048_576)
    expect(models[0].modelMaxWindow).toBe(1_048_576)
    expect(models[0].windowSource).toBe('model-max')
    // alias join: the option value is `deepseek-flash`, the catalogue's id is longer
    expect(models[2].contextWindow).toBe(1_048_576)
  })

  it('marks exactly the session’s current model', () => {
    expect(buildPickerModels(SESSION, CATALOG).filter((m) => m.current).map((m) => m.id)).toEqual([
      'zai-glm-5-3',
    ])
  })

  it('still yields a tile for a model the catalogue knows nothing about', () => {
    const models = buildPickerModels(SESSION, [])
    expect(models).toHaveLength(4)
    expect(models.every((m) => m.contextWindow === null)).toBe(true)
    expect(models.every((m) => m.windowSource === null)).toBe(true)
  })

  // The #6 ruling: the session's effective window is the number the app tells.
  it('caps every caption at the session window once the session reports one', () => {
    const models = buildPickerModels(SESSION, CATALOG, 400_000)
    expect(models[0].contextWindow).toBe(400_000)
    expect(models[0].modelMaxWindow).toBe(1_048_576)
    expect(models[0].windowSource).toBe('session')
    // A model with no catalogue entry has no maximum to cap: the session window stands.
    expect(models[3].contextWindow).toBe(400_000)
  })

  it('never inflates a smaller model past its own maximum', () => {
    const small: ModelCatalogEntry[] = [
      { ...CATALOG[0], modelId: 'small-model', aliases: [], contextWindow: 262_144 },
    ]
    const session: ThreadModels = {
      currentModelId: 'small-model',
      availableModels: [{ modelId: 'small-model', name: 'Small' }],
    }
    expect(buildPickerModels(session, small, 400_000)[0].contextWindow).toBe(262_144)
  })

  it('ignores a non-positive session window (a garbled reading)', () => {
    expect(buildPickerModels(SESSION, CATALOG, 0)[0].contextWindow).toBe(1_048_576)
    expect(buildPickerModels(SESSION, CATALOG, 0)[0].windowSource).toBe('model-max')
  })

  // Watch-item #7: the same model advertised twice stays pickable, but is labelled.
  it('annotates the alias duplicate instead of hiding a selectable value', () => {
    const models = buildPickerModels(DUPLICATED_SESSION, CATALOG, 400_000)
    expect(models).toHaveLength(2)
    expect(models[0]).toMatchObject({ id: 'deepseek-v4-1-flash-1017', aliasOf: null })
    expect(models[1]).toMatchObject({
      id: 'deepseek-flash',
      aliasOf: 'deepseek-v4-1-flash-1017',
    })
  })
})

describe('formatContextWindow', () => {
  it('renders the caption the tile shows', () => {
    expect(formatContextWindow(1_048_576)).toBe('1M')
    expect(formatContextWindow(1_572_864)).toBe('1.6M')
    expect(formatContextWindow(262_144)).toBe('262K')
    expect(formatContextWindow(400_000)).toBe('400K')
    expect(formatContextWindow(524_288)).toBe('524K')
    expect(formatContextWindow(8_192)).toBe('8K')
  })

  it('renders the same nominal million identically from either source', () => {
    // config.toml's rounded 1_000_000 must not read as 977K beside the catalogue's
    // 1_048_576 (the disagreement T3 flagged).
    expect(formatContextWindow(1_000_000)).toBe(formatContextWindow(1_048_576))
  })

  it('returns null (no caption) rather than a fake zero', () => {
    expect(formatContextWindow(null)).toBeNull()
    expect(formatContextWindow(0)).toBeNull()
    expect(formatContextWindow(Number.NaN)).toBeNull()
  })
})

describe('describeContextWindow', () => {
  it('says which window a caption is when it is not the session’s', () => {
    expect(describeContextWindow(1_048_576, 'model-max')).toBe('1M max')
    expect(describeContextWindow(400_000, 'session')).toBe('400K')
    expect(describeContextWindow(null, null)).toBeNull()
  })
})
