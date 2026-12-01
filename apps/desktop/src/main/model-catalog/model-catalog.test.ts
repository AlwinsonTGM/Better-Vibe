import { describe, expect, it } from 'vitest'
import {
  mergeModelCatalog,
  parseCachedCatalog,
  parseConfiguredModels,
} from './model-catalog'

/**
 * Fixtures are trimmed from the REAL files' shapes (vibe-acp 3.1.5): `config.toml`'s
 * `[[models]]` block alongside its `[tools.bash]` allowlist and `[[mcp_servers]]`, and
 * `model_catalog_cache.json`'s credential-keyed buckets.
 */
const CONFIG_TOML = `theme = "catppuccin-frappe"
active_model = "zai-glm-5-3"

[[models]]
name = "deepseek-v4-1-flash-1017"
provider = "mistral"
alias = "deepseek-flash"
display_name = "DeepSeek V4.1 Flash 1017"
max_context_length = 1000000
thinking = "max"

[tools.bash]
allowlist = ["ls", "grep", "git status"]  # never surfaced

[[mcp_servers]]
name = "chrome-devtools"
transport = "stdio"
command = "npx"
`

const CATALOG_JSON = JSON.stringify({
  'older-bucket': {
    stored_at_timestamp: 1,
    payload: {
      models: [{ id: 'stale-model', label: 'Stale', max_context_length: 4096 }],
    },
  },
  'fresh-bucket': {
    stored_at_timestamp: 2,
    payload: {
      models: [
        {
          id: 'mistral-large-4-0',
          label: 'Mistral Large 4',
          aliases: ['mistral-large-4', 'mistral-large-4-0-3'],
          publisher: 'mistral',
          max_context_length: 1048576,
          parameters: { reasoning: ['low', 'medium', 'high'] },
        },
        {
          id: 'deepseek-v4-1-flash-1017',
          label: 'DeepSeek V4.1 Flash (Mistral Hosted)',
          aliases: [],
          publisher: 'deepseek',
          max_context_length: 1048576,
          parameters: { reasoning: ['none', 'low', 'high', 'max'] },
        },
      ],
    },
  },
})

describe('parseConfiguredModels', () => {
  it('reads only the [[models]] block and its scalars', () => {
    expect(parseConfiguredModels(CONFIG_TOML)).toEqual([
      {
        name: 'deepseek-v4-1-flash-1017',
        alias: 'deepseek-flash',
        displayName: 'DeepSeek V4.1 Flash 1017',
        maxContextLength: 1_000_000,
      },
    ])
  })

  it('never leaks a non-model table (allowlists, MCP servers) into the list', () => {
    const entries = parseConfiguredModels(CONFIG_TOML)
    expect(JSON.stringify(entries)).not.toContain('grep')
    expect(JSON.stringify(entries)).not.toContain('npx')
  })

  it('tolerates an empty or header-less file', () => {
    expect(parseConfiguredModels('')).toEqual([])
    expect(parseConfiguredModels('active_model = "x"\n')).toEqual([])
  })

  it('keeps a `#` inside a quoted string and drops a trailing comment', () => {
    const toml = '[[models]]\nalias = "my#model"  # inline\ndisplay_name = "A # b"\n'
    expect(parseConfiguredModels(toml)).toEqual([
      { name: null, alias: 'my#model', displayName: 'A # b', maxContextLength: null },
    ])
  })
})

describe('parseCachedCatalog', () => {
  it('reads the freshest bucket only', () => {
    const models = parseCachedCatalog(CATALOG_JSON)
    expect(models.map((m) => m.id)).toEqual(['mistral-large-4-0', 'deepseek-v4-1-flash-1017'])
    expect(models[0].reasoning).toEqual(['low', 'medium', 'high'])
    expect(models[0].publisher).toBe('mistral')
    expect(models[0].maxContextLength).toBe(1_048_576)
  })

  it('survives malformed JSON and a shapeless payload', () => {
    expect(parseCachedCatalog('{not json')).toEqual([])
    expect(parseCachedCatalog('{"a":{"payload":{}}}')).toEqual([])
    expect(parseCachedCatalog('[]')).toEqual([])
  })
})

describe('mergeModelCatalog', () => {
  it('joins config.toml onto the cached entry by name, keeping the catalogue reasoning levels', () => {
    const entries = mergeModelCatalog({ configToml: CONFIG_TOML, catalogCacheJson: CATALOG_JSON })
    const deepseek = entries.find((e) => e.modelId === 'deepseek-v4-1-flash-1017')
    expect(deepseek).toBeDefined()
    // config.toml's own display_name wins over the cache label …
    expect(deepseek?.displayName).toBe('DeepSeek V4.1 Flash 1017')
    // … its max_context_length is authoritative …
    expect(deepseek?.contextWindow).toBe(1_000_000)
    // … but `thinking` is a single default, so the cache keeps the LEVELS list.
    expect(deepseek?.reasoning).toEqual(['none', 'low', 'high', 'max'])
    // The `--model` alias must resolve to this entry.
    expect(deepseek?.aliases).toContain('deepseek-flash')
  })

  it('keeps cache-only models, so the picker covers every selectable model', () => {
    const entries = mergeModelCatalog({ configToml: CONFIG_TOML, catalogCacheJson: CATALOG_JSON })
    expect(entries.map((e) => e.modelId)).toEqual([
      'mistral-large-4-0',
      'deepseek-v4-1-flash-1017',
    ])
  })

  it('adds a config.toml-only model, addressed by its alias', () => {
    const toml = '[[models]]\nname = "local-gemma"\nalias = "gemma"\ndisplay_name = "Local Gemma"\n'
    const entries = mergeModelCatalog({ configToml: toml, catalogCacheJson: null })
    expect(entries).toEqual([
      {
        modelId: 'gemma',
        aliases: ['local-gemma'],
        displayName: 'Local Gemma',
        contextWindow: null,
        publisher: null,
        reasoning: [],
      },
    ])
  })

  it('degrades to whatever is readable when either file is missing', () => {
    expect(mergeModelCatalog({ configToml: null, catalogCacheJson: null })).toEqual([])
    expect(mergeModelCatalog({ configToml: null, catalogCacheJson: CATALOG_JSON })).toHaveLength(2)
  })
})
