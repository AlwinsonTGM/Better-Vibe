/**
 * First-prompt handoff — the seam that lets the new-chat hero's input actually
 * start a chat (#the "chat right away" ask). The hero's composer cannot send a
 * prompt itself: a turn needs a Thread hosted on a LIVE agent, and at hero time
 * the target Workspace may be idle (no agent yet). So the hero's submit hands
 * the payload to App.tsx, which routes it here while it starts the machinery:
 *
 *   - target Workspace already connected → App mints a draft Thread
 *     (`newThread`) and stashes the payload against THAT Thread id;
 *   - target Workspace idle → App stashes against the WORKSPACE id and
 *     `selectWorkspace`s it. When the connect lands (`applyConnectResult`), the
 *     agent's auto-opened Thread is known, and the stash is PROMOTED to it.
 *
 * Either way the payload ends keyed to a Thread id, and the mounted Conversation
 * for that Thread TAKES it on mount (destructively, so a StrictMode remount or
 * a switch-away-and-back never double-sends) and sends it through the ordinary
 * `submitPrompt` lifecycle — the draft mints its durable session on this first
 * prompt, exactly like a composer send (#58). The payload carries the hero
 * composer's staged images with it (media input on the session stage).
 *
 * The stash is renderer session memory (a Map, not localStorage): an abandoned
 * app session leaves no residue, matching the draft-Thread rule (nothing
 * persists before the first prompt).
 */

/** A staged image riding the first prompt (the composer's send shape). */
export interface FirstPromptImage {
  data: string
  mimeType: string
  previewUrl: string
}

/** One first prompt: the trimmed text plus any staged images. */
export interface FirstPromptPayload {
  text: string
  images: FirstPromptImage[]
}

/** Stashed payloads per minted/known Thread id. */
const byThread = new Map<string, FirstPromptPayload>()

/** Stashed payloads per Workspace awaiting its connect (promoted on landing). */
const byWorkspace = new Map<string, FirstPromptPayload>()

/** Trim on the way in: a whitespace-only text is no prompt at all. */
function normalizePayload(text: string, images: FirstPromptImage[]): FirstPromptPayload | null {
  const trimmed = text.trim()
  if (!trimmed && images.length === 0) return null
  return { text: trimmed, images }
}

/** Stash a first prompt for a KNOWN Thread id (App's connected-workspace path). */
export function stashThreadFirstPrompt(threadId: string, payload: FirstPromptPayload): void {
  const normalized = normalizePayload(payload.text, payload.images)
  if (!normalized) return
  byThread.set(threadId, normalized)
}

/** Stash a first prompt for a WORKSPACE (App's idle path); promoted on connect. */
export function stashWorkspaceFirstPrompt(workspaceId: string, payload: FirstPromptPayload): void {
  const normalized = normalizePayload(payload.text, payload.images)
  if (!normalized) return
  byWorkspace.set(workspaceId, normalized)
}

/**
 * Move the Workspace's stash onto the Thread its connect landed on. Called by
 * App's `applyConnectResult` with the auto-opened Thread. A no-op (false) when
 * nothing was stashed — which is every ordinary connect.
 */
export function promoteWorkspaceFirstPrompt(workspaceId: string, threadId: string): boolean {
  const payload = byWorkspace.get(workspaceId)
  if (payload === undefined) return false
  byWorkspace.delete(workspaceId)
  byThread.set(threadId, payload)
  return true
}

/**
 * Take (destructively) the stashed first prompt for a Thread — called once by
 * the Conversation on mount. Destructive on purpose: the take is the send guard,
 * so a dev double-mount, a remount, or a later revisit of the Thread can never
 * fire the same opening prompt twice.
 */
export function takeThreadFirstPrompt(threadId: string): FirstPromptPayload | null {
  const payload = byThread.get(threadId)
  if (payload === undefined) return null
  byThread.delete(threadId)
  return payload
}

/** Test/inspection helper: is anything stashed anywhere right now? */
export function firstPromptQueueIsEmpty(): boolean {
  return byThread.size === 0 && byWorkspace.size === 0
}

/** Test/inspection helper: drop everything (never called by the app). */
export function clearFirstPromptQueue(): void {
  byThread.clear()
  byWorkspace.clear()
}
