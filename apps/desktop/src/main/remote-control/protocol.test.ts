import { describe, expect, it } from 'vitest'
import type { TranscriptEntry, WorkspaceThreads } from '../../shared/ipc'
import {
  entryToServerMessage,
  MAX_REMOTE_PROMPT_CHARS,
  parseClientMessage,
  toRemoteWorkspaces,
  transcriptItems,
} from './protocol'

/**
 * The Remote control wire protocol, as pure functions. Two things are pinned
 * here: the STRICTNESS of the one client message (a phone may only send a prompt,
 * and a body that does not say exactly that is refused) and the fact that the
 * live transcript is a projection of the durable log — the same `extractProse`
 * rule Search uses — so the phone cannot show a conversation the desk would not.
 */

describe('parseClientMessage', () => {
  it('accepts a send', () => {
    expect(parseClientMessage('{"type":"send","threadId":"t1","text":"hi"}')).toEqual({
      ok: true,
      message: { type: 'send', threadId: 't1', text: 'hi' },
    })
  })

  it('refuses anything that is not JSON', () => {
    expect(parseClientMessage('nope')).toEqual({ ok: false, reason: 'not JSON' })
  })

  it('refuses a non-object body', () => {
    expect(parseClientMessage('[]')).toEqual({ ok: false, reason: 'not an object' })
  })

  it('refuses an unknown message type', () => {
    expect(parseClientMessage('{"type":"delete","threadId":"t1"}')).toEqual({
      ok: false,
      reason: 'unsupported message type',
    })
  })

  it('refuses a missing threadId', () => {
    expect(parseClientMessage('{"type":"send","text":"hi"}')).toEqual({
      ok: false,
      reason: 'invalid threadId',
    })
  })

  it('refuses empty text', () => {
    expect(parseClientMessage('{"type":"send","threadId":"t1","text":""}')).toEqual({
      ok: false,
      reason: 'empty text',
    })
  })

  it('refuses a prompt past the cap', () => {
    const text = 'x'.repeat(MAX_REMOTE_PROMPT_CHARS + 1)
    expect(parseClientMessage(JSON.stringify({ type: 'send', threadId: 't1', text }))).toEqual({
      ok: false,
      reason: 'prompt too long',
    })
  })
})

describe('toRemoteWorkspaces', () => {
  const workspaces: WorkspaceThreads[] = [
    {
      id: 'w1',
      dir: '/code/app',
      displayName: 'app',
      lastOpenedAt: 2,
      threads: [
        { id: 't1', workspaceId: 'w1', sessionId: 's1', title: 'Fix the tests', createdAt: 1, lastActiveAt: 2 },
        { id: 't2', workspaceId: 'w1', sessionId: null, title: null, createdAt: 1, lastActiveAt: 2 },
      ],
    },
  ]

  it('projects workspace identity and per-thread status', () => {
    const view = toRemoteWorkspaces(workspaces, (threadId) =>
      threadId === 't1'
        ? { streaming: true, needsAttention: false }
        : { streaming: false, needsAttention: true },
    )
    expect(view).toEqual([
      {
        id: 'w1',
        displayName: 'app',
        dir: '/code/app',
        threads: [
          { id: 't1', title: 'Fix the tests', streaming: true, needsAttention: false },
          { id: 't2', title: null, streaming: false, needsAttention: true },
        ],
      },
    ])
  })
})

describe('entryToServerMessage', () => {
  it('mirrors a user prompt as a user paragraph', () => {
    const entry: TranscriptEntry = { t: 'user-prompt', id: 'p1', text: 'run the tests' }
    expect(entryToServerMessage('t1', entry, 7)).toEqual({
      type: 'transcript',
      threadId: 't1',
      item: { id: 'p1', role: 'user', text: 'run the tests', at: 7 },
    })
  })

  it('mirrors an agent message chunk, keyed by its message id', () => {
    const entry: TranscriptEntry = {
      t: 'acp-event',
      payload: {
        method: 'session/update',
        params: {
          update: {
            sessionUpdate: 'agent_message_chunk',
            messageId: 'm1',
            content: { type: 'text', text: 'All green.' },
          },
        },
      },
    }
    expect(entryToServerMessage('t1', entry, 7)).toMatchObject({
      item: { id: 'assistant:m1', role: 'agent', text: 'All green.' },
    })
  })

  it('drops reasoning and tool payloads', () => {
    const thought: TranscriptEntry = {
      t: 'acp-event',
      payload: {
        method: 'session/update',
        params: { update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'hm' } } },
      },
    }
    expect(entryToServerMessage('t1', thought, 7)).toBeNull()
  })

  it('surfaces a turn error as an error message', () => {
    expect(entryToServerMessage('t1', { t: 'turn-error', message: 'boom' }, 7)).toEqual({
      type: 'error',
      threadId: 't1',
      message: 'boom',
    })
  })

  it('drops lifecycle entries the page has no copy for', () => {
    expect(entryToServerMessage('t1', { t: 'turn-complete' }, 7)).toBeNull()
    expect(entryToServerMessage('t1', { t: 'agent-rebound' }, 7)).toBeNull()
  })
})

describe('transcriptItems', () => {
  it('keeps only the conversation, in order', () => {
    const entries: TranscriptEntry[] = [
      { t: 'user-prompt', id: 'p1', text: 'why is it red?' },
      { t: 'turn-complete' },
      {
        t: 'acp-event',
        payload: {
          method: 'session/update',
          params: {
            update: {
              sessionUpdate: 'agent_message_chunk',
              messageId: 'm1',
              content: { type: 'text', text: 'A snapshot is stale.' },
            },
          },
        },
      },
    ]
    expect(transcriptItems(entries, 5).map((item) => [item.role, item.text])).toEqual([
      ['user', 'why is it red?'],
      ['agent', 'A snapshot is stale.'],
    ])
  })

  it('merges one message’s streamed chunks into a single item', () => {
    const chunk = (text: string): TranscriptEntry => ({
      t: 'acp-event',
      payload: {
        method: 'session/update',
        params: {
          update: { sessionUpdate: 'agent_message_chunk', messageId: 'm1', content: { type: 'text', text } },
        },
      },
    })
    expect(transcriptItems([chunk('All '), chunk('green.')], 5)).toEqual([
      { id: 'assistant:m1', role: 'agent', text: 'All green.', at: 5 },
    ])
  })
})
