import type { TranscriptEntry, WorkspaceThreads } from '../../shared/ipc'
import { extractProse } from '../search/transcript-prose'
import type { ThreadStatus } from '../thread-status'

/**
 * The Remote control wire protocol (session-stage phase 3) — pure shapes, so the
 * server stays a transport and the page stays a renderer.
 *
 * Two rules shape everything here:
 *
 *  1. **Main's existing state is the source.** A workspace/thread view is a
 *     projection of `groupThreadsByWorkspace(store.snapshot())` plus
 *     `ThreadStatusTracker.statusFor`, and a transcript item is
 *     `extractProse`'s answer — the SAME extractor Search's FTS projection uses.
 *     There is no second notion of "what a thread is" or "what counts as
 *     conversation", so the phone can never disagree with the desk.
 *  2. **Agent-authored text only ever travels as a string.** Nothing here builds
 *     HTML; the page writes every payload through `textContent`.
 */

/** A Thread as the page lists it: identity + the two live flags. */
export interface RemoteThreadView {
  id: string
  title: string | null
  streaming: boolean
  needsAttention: boolean
}

export interface RemoteWorkspaceView {
  id: string
  displayName: string
  dir: string
  threads: RemoteThreadView[]
}

/** One paragraph of a thread's conversation (the seed a phone reads on tap). */
export interface RemoteTranscriptItem {
  /** Stable key: the transcript entry id, or `assistant:<messageId>` for a reply. */
  id: string
  role: 'user' | 'agent'
  text: string
  /** When the entry was teed (epoch ms) — display order only, not a sort key. */
  at: number
}

/** The `/status` body. `uptimeMs` is how long the LISTENER has been up. */
export interface RemoteStatusPayload {
  version: string
  startedAt: number
  uptimeMs: number
  workspaces: RemoteWorkspaceView[]
}

/**
 * Everything the server pushes, and everything it answers a client message with
 * — one discriminated union so the page's `switch` is exhaustive by construction.
 *
 * `hello` is the connect-time seed: it carries the whole workspace/thread list,
 * so a phone that reconnects never has to re-poll to learn what exists.
 */
export type RemoteServerMessage =
  | ({ type: 'hello' } & RemoteStatusPayload)
  | { type: 'status'; threadId: string; streaming: boolean; needsAttention: boolean }
  | { type: 'transcript'; threadId: string; item: RemoteTranscriptItem }
  | { type: 'sent'; threadId: string }
  | { type: 'error'; threadId: string | null; message: string }

/** The one client -> server message: send a prompt to an existing Thread. */
export interface RemoteSendMessage {
  type: 'send'
  threadId: string
  text: string
}

/** The longest prompt the phone may send — a paste, not an upload. */
export const MAX_REMOTE_PROMPT_CHARS = 8000
/** Thread ids are minted uuids; anything wildly longer is not one of ours. */
const MAX_THREAD_ID_CHARS = 200

/**
 * Validate one client message. Strict on purpose (unknown `type`, missing ids,
 * wrong shapes are all refused): the only thing a phone may do is send a prompt,
 * and a body that does not say exactly that is not worth interpreting.
 */
export function parseClientMessage(
  raw: string,
): { ok: true; message: RemoteSendMessage } | { ok: false; reason: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, reason: 'not JSON' }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'not an object' }
  }
  const message = parsed as Record<string, unknown>
  if (message.type !== 'send') return { ok: false, reason: 'unsupported message type' }
  const { threadId, text } = message
  if (typeof threadId !== 'string' || threadId.length === 0 || threadId.length > MAX_THREAD_ID_CHARS) {
    return { ok: false, reason: 'invalid threadId' }
  }
  if (typeof text !== 'string' || text.length === 0) return { ok: false, reason: 'empty text' }
  if (text.length > MAX_REMOTE_PROMPT_CHARS) return { ok: false, reason: 'prompt too long' }
  return { ok: true, message: { type: 'send', threadId, text } }
}

/**
 * Project the persisted Workspace/Thread list with live statuses.
 *
 * One row per Workspace, threads in the store's order (most recent first — the
 * same order the desktop sidebar uses), so the phone reads like a narrower
 * version of the desk rather than its own idea of the list.
 */
export function toRemoteWorkspaces(
  workspaces: readonly WorkspaceThreads[],
  statusFor: (threadId: string) => ThreadStatus,
): RemoteWorkspaceView[] {
  return workspaces.map((workspace) => ({
    id: workspace.id,
    displayName: workspace.displayName,
    dir: workspace.dir,
    threads: workspace.threads.map((thread) => {
      const status = statusFor(thread.id)
      return {
        id: thread.id,
        title: thread.title,
        streaming: status.streaming,
        needsAttention: status.needsAttention,
      }
    }),
  }))
}

/**
 * Map one teed transcript entry to what the phone should see, or null for entries
 * it has no way to render.
 *
 * The live stream is the DURABLE LOG, mirrored: main tees every conversation
 * input through `TranscriptBridge.tee`, so subscribing there gives the phone the
 * same entries a later reopen replays — a prompt sent from the desk, the agent's
 * streamed chunks, a turn error. Deliberately dropped: reasoning and tool
 * payloads (never conversation prose — `extractProse`'s own rule), permission
 * answers (no buttons on the phone in v1) and lifecycle notices whose copy is a
 * renderer constant the page would have to duplicate.
 */
export function entryToServerMessage(
  threadId: string,
  entry: TranscriptEntry,
  at: number,
): RemoteServerMessage | null {
  const prose = extractProse(entry)
  if (prose) {
    const id =
      entry.t === 'user-prompt' ? entry.id : (prose.itemId ?? `chunk:${at}:${prose.text.length}`)
    return {
      type: 'transcript',
      threadId,
      item: {
        id,
        role: entry.t === 'user-prompt' ? 'user' : 'agent',
        text: prose.text,
        at,
      },
    }
  }
  if (entry.t === 'turn-error') {
    return { type: 'error', threadId, message: entry.message }
  }
  return null
}

/**
 * The seed a transcript read answers with: the same projection as the live
 * stream, taken from the durable log.
 *
 * Chunks of ONE agent message are MERGED into a single item (keyed by
 * `assistant:<messageId>`), because that is what the message is: the desktop
 * reducer folds the chunks the same way, and unmerged they would reach the phone
 * as one paragraph per token burst.
 */
export function transcriptItems(
  entries: readonly TranscriptEntry[],
  at: number,
): RemoteTranscriptItem[] {
  const items: RemoteTranscriptItem[] = []
  const byId = new Map<string, RemoteTranscriptItem>()
  for (const entry of entries) {
    const message = entryToServerMessage('', entry, at)
    if (message?.type !== 'transcript') continue
    const existing = byId.get(message.item.id)
    if (existing) {
      existing.text += message.item.text
      continue
    }
    const item = { ...message.item }
    byId.set(item.id, item)
    items.push(item)
  }
  return items
}
