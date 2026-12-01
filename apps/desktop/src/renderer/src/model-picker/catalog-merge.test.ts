import { describe, expect, it } from 'vitest'
import type { ModelCatalogEntry, ThreadModels } from '../../../shared/ipc'
import {
  buildPickerModels,
  contextWindowFor,
  describeContextWindow,
  findEntry,
  formatContextWindow,
  orderModels,
  providerLabel,
  type PickerModel,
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

  // The #8 label ruling: the session's effective window is the number the app tells.
  it('shows the session window once the session reports one', () => {
    const models = buildPickerModels(SESSION, CATALOG, 400_000)
    expect(models[0].contextWindow).toBe(400_000)
    expect(models[0].modelMaxWindow).toBe(1_048_576)
    expect(models[0].windowSource).toBe('session')
    // A model with no catalogue entry has no maximum to cap: the session window stands.
    expect(models[3].contextWindow).toBe(400_000)
  })

  it('never inflates a smaller model past its own maximum — and says the number is its max', () => {
    const small: ModelCatalogEntry[] = [
      { ...CATALOG[0], modelId: 'small-model', aliases: [], contextWindow: 262_144 },
    ]
    const session: ThreadModels = {
      currentModelId: 'small-model',
      availableModels: [{ modelId: 'small-model', name: 'Small' }],
    }
    const [model] = buildPickerModels(session, small, 400_000)
    expect(model.contextWindow).toBe(262_144)
    expect(model.windowSource).toBe('model-max')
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

describe('providerLabel', () => {
  it('prettifies the publisher the catalogue reports', () => {
    expect(providerLabel('mistral', 'irrelevant')).toBe('Mistral')
    expect(providerLabel('zai', 'irrelevant')).toBe('Z.ai')
    expect(providerLabel('deepseek', 'irrelevant')).toBe('DeepSeek')
    expect(providerLabel('Mistral', 'irrelevant')).toBe('Mistral')
  })

  it('falls back to the family the model id names (a config.toml-only model)', () => {
    expect(providerLabel(null, 'deepseek-flash')).toBe('DeepSeek')
    expect(providerLabel(null, 'zai-glm-5-3')).toBe('Z.ai')
    expect(providerLabel(null, 'glm-5-3-flash')).toBe('Z.ai')
    expect(providerLabel(null, 'devstral-small')).toBe('Mistral')
    expect(providerLabel(null, 'codestral-2508')).toBe('Mistral')
  })

  it('says nothing rather than guessing', () => {
    expect(providerLabel(null, 'local')).toBeNull()
    expect(providerLabel(null, 'my-private-ft')).toBeNull()
  })

  it('title-cases a publisher key it has never seen', () => {
    expect(providerLabel('cohere', 'irrelevant')).toBe('Cohere')
  })
})

describe('orderModels', () => {
  const row = (over: Partial<PickerModel> & Pick<PickerModel, 'id' | 'name'>): PickerModel => ({
    modelMaxWindow: null,
    contextWindow: null,
    windowSource: null,
    provider: null,
    aliasOf: null,
    current: false,
    ...over,
  })

  it('stacks a provider’s models together, providers alphabetically, unknown last', () => {
    const ordered = orderModels([
      row({ id: 'local', name: 'Local Gemma' }),
      row({ id: 'zai-glm-5-3', name: 'GLM 5.3 (Mistral Hosted)', provider: 'Z.ai' }),
      row({ id: 'mistral-large-4-0', name: 'Mistral Large 4', provider: 'Mistral' }),
      row({ id: 'zai-glm-5-3-flash', name: 'GLM 5.3 Flash (Mistral Hosted)', provider: 'Z.ai' }),
    ])
    expect(ordered.map((m) => m.id)).toEqual([
      'mistral-large-4-0',
      'zai-glm-5-3',
      'zai-glm-5-3-flash',
      'local',
    ])
  })

  it('is stable for identical names (the session’s order survives)', () => {
    const ordered = orderModels([
      row({ id: 'a', name: 'Same', provider: 'Mistral' }),
      row({ id: 'b', name: 'Same', provider: 'Mistral' }),
    ])
    expect(ordered.map((m) => m.id)).toEqual(['a', 'b'])
  })

  it('does not mutate the list it is given', () => {
    const input = [row({ id: 'b', name: 'B', provider: 'Mistral' }), row({ id: 'a', name: 'A', provider: 'Mistral' })]
    orderModels(input)
    expect(input.map((m) => m.id)).toEqual(['b', 'a'])
  })
})
