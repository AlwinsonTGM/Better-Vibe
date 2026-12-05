import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearFirstPromptQueue,
  firstPromptQueueIsEmpty,
  promoteWorkspaceFirstPrompt,
  stashThreadFirstPrompt,
  stashWorkspaceFirstPrompt,
  takeThreadFirstPrompt,
  type FirstPromptImage,
} from './first-prompt-queue'

const IMG: FirstPromptImage = { data: 'aGk=', mimeType: 'image/png', previewUrl: 'data:image/png;base64,aGk=' }

beforeEach(() => {
  clearFirstPromptQueue()
})

describe('stashThreadFirstPrompt', () => {
  it('stores trimmed text with its images, retrievable once', () => {
    stashThreadFirstPrompt('t1', { text: '  hello world  ', images: [IMG] })
    expect(takeThreadFirstPrompt('t1')).toEqual({ text: 'hello world', images: [IMG] })
    expect(firstPromptQueueIsEmpty()).toBe(true)
  })

  it('ignores a blank, image-less payload rather than queueing an empty prompt', () => {
    stashThreadFirstPrompt('t1', { text: '   ', images: [] })
    expect(takeThreadFirstPrompt('t1')).toBeNull()
  })

  it('keeps an image-only prompt (the composer may send attachments alone)', () => {
    stashThreadFirstPrompt('t1', { text: '', images: [IMG] })
    expect(takeThreadFirstPrompt('t1')).toEqual({ text: '', images: [IMG] })
  })
})

describe('takeThreadFirstPrompt', () => {
  it('is destructive: a second take (remount) gets nothing', () => {
    stashThreadFirstPrompt('t1', { text: 'once only', images: [] })
    expect(takeThreadFirstPrompt('t1')).toEqual({ text: 'once only', images: [] })
    expect(takeThreadFirstPrompt('t1')).toBeNull()
  })

  it('answers null for unknown threads', () => {
    expect(takeThreadFirstPrompt('nope')).toBeNull()
  })
})

describe('promoteWorkspaceFirstPrompt', () => {
  it('moves a workspace stash onto the connect-landed thread', () => {
    stashWorkspaceFirstPrompt('ws1', { text: 'start me up', images: [IMG] })
    expect(promoteWorkspaceFirstPrompt('ws1', 'thread-9')).toBe(true)
    expect(takeThreadFirstPrompt('thread-9')).toEqual({ text: 'start me up', images: [IMG] })
    expect(firstPromptQueueIsEmpty()).toBe(true)
  })

  it('is a no-op for ordinary connects (nothing stashed)', () => {
    expect(promoteWorkspaceFirstPrompt('ws1', 'thread-1')).toBe(false)
    expect(takeThreadFirstPrompt('thread-1')).toBeNull()
  })

  it('does not resurrect a workspace stash on a second connect', () => {
    stashWorkspaceFirstPrompt('ws1', { text: 'one shot', images: [] })
    expect(promoteWorkspaceFirstPrompt('ws1', 't-a')).toBe(true)
    expect(promoteWorkspaceFirstPrompt('ws1', 't-b')).toBe(false)
    expect(takeThreadFirstPrompt('t-b')).toBeNull()
  })
})

describe('stashWorkspaceFirstPrompt', () => {
  it('keeps the latest payload when re-stashed', () => {
    stashWorkspaceFirstPrompt('ws1', { text: 'first', images: [] })
    stashWorkspaceFirstPrompt('ws1', { text: 'second', images: [] })
    promoteWorkspaceFirstPrompt('ws1', 't1')
    expect(takeThreadFirstPrompt('t1')).toEqual({ text: 'second', images: [] })
  })
})
