import { describe, expect, it } from 'vitest'
import type { ModelCatalogEntry, ThreadModels } from '../../../shared/ipc'
import { buildPickerModels, findEntry, formatContextWindow } from './catalog-merge'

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
  })
})

describe('formatContextWindow', () => {
  it('renders the caption the tile shows', () => {
    expect(formatContextWindow(1_048_576)).toBe('1M')
    expect(formatContextWindow(262_144)).toBe('256K')
    expect(formatContextWindow(524_288)).toBe('512K')
    expect(formatContextWindow(1_572_864)).toBe('1.5M')
    expect(formatContextWindow(8_192)).toBe('8K')
  })

  it('returns null (no caption) rather than a fake zero', () => {
    expect(formatContextWindow(null)).toBeNull()
    expect(formatContextWindow(0)).toBeNull()
  })
})
