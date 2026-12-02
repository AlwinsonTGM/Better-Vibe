import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearFirstPromptQueue,
  firstPromptQueueIsEmpty,
  promoteWorkspaceFirstPrompt,
  stashThreadFirstPrompt,
  stashWorkspaceFirstPrompt,
  takeThreadFirstPrompt,
} from './first-prompt-queue'

beforeEach(() => {
  clearFirstPromptQueue()
})

describe('stashThreadFirstPrompt', () => {
  it('stores trimmed text, retrievable once', () => {
    stashThreadFirstPrompt('t1', '  hello world  ')
    expect(takeThreadFirstPrompt('t1')).toBe('hello world')
    expect(firstPromptQueueIsEmpty()).toBe(true)
  })

  it('ignores blank text rather than queueing an empty prompt', () => {
    stashThreadFirstPrompt('t1', '   ')
    expect(takeThreadFirstPrompt('t1')).toBeNull()
  })
})

describe('takeThreadFirstPrompt', () => {
  it('is destructive: a second take (remount) gets nothing', () => {
    stashThreadFirstPrompt('t1', 'once only')
    expect(takeThreadFirstPrompt('t1')).toBe('once only')
    expect(takeThreadFirstPrompt('t1')).toBeNull()
  })

  it('answers null for unknown threads', () => {
    expect(takeThreadFirstPrompt('nope')).toBeNull()
  })
})

describe('promoteWorkspaceFirstPrompt', () => {
  it('moves a workspace stash onto the connect-landed thread', () => {
    stashWorkspaceFirstPrompt('ws1', 'start me up')
    expect(promoteWorkspaceFirstPrompt('ws1', 'thread-9')).toBe(true)
    expect(takeThreadFirstPrompt('thread-9')).toBe('start me up')
    expect(firstPromptQueueIsEmpty()).toBe(true)
  })

  it('is a no-op for ordinary connects (nothing stashed)', () => {
    expect(promoteWorkspaceFirstPrompt('ws1', 'thread-1')).toBe(false)
    expect(takeThreadFirstPrompt('thread-1')).toBeNull()
  })

  it('does not resurrect a workspace stash on a second connect', () => {
    stashWorkspaceFirstPrompt('ws1', 'one shot')
    expect(promoteWorkspaceFirstPrompt('ws1', 't-a')).toBe(true)
    expect(promoteWorkspaceFirstPrompt('ws1', 't-b')).toBe(false)
    expect(takeThreadFirstPrompt('t-b')).toBeNull()
  })
})

describe('stashWorkspaceFirstPrompt', () => {
  it('keeps the latest text when re-stashed', () => {
    stashWorkspaceFirstPrompt('ws1', 'first')
    stashWorkspaceFirstPrompt('ws1', 'second')
    promoteWorkspaceFirstPrompt('ws1', 't1')
    expect(takeThreadFirstPrompt('t1')).toBe('second')
  })
})
