/**
 * First-prompt handoff — the seam that lets the new-chat hero's input actually
 * start a chat (#the "chat right away" ask). The hero's composer cannot send a
 * prompt itself: a turn needs a Thread hosted on a LIVE agent, and at hero time
 * the target Workspace may be idle (no agent yet). So the hero's submit hands
 * the text to App.tsx, which routes it here while it starts the machinery:
 *
 *   - target Workspace already connected → App mints a draft Thread
 *     (`newThread`) and stashes the text against THAT Thread id;
 *   - target Workspace idle → App stashes against the WORKSPACE id and
 *     `selectWorkspace`s it. When the connect lands (`applyConnectResult`), the
 *     agent's auto-opened Thread is known, and the stash is PROMOTED to it.
 *
 * Either way the text ends keyed to a Thread id, and the mounted Conversation
 * for that Thread TAKES it on mount (destructively, so a StrictMode remount or
 * a switch-away-and-back never double-sends) and sends it through the ordinary
 * `submitPrompt` lifecycle — the draft mints its durable session on this first
 * prompt, exactly like a composer send (#58).
 *
 * The stash is renderer session memory (a Map, not localStorage): an abandoned
 * app session leaves no residue, matching the draft-Thread rule (nothing
 * persists before the first prompt).
 */

/** Stashed text per minted/known Thread id. */
const byThread = new Map<string, string>()

/** Stashed text per Workspace awaiting its connect (promoted on landing). */
const byWorkspace = new Map<string, string>()

/** Stash a first prompt for a KNOWN Thread id (App's connected-workspace path). */
export function stashThreadFirstPrompt(threadId: string, text: string): void {
  const trimmed = text.trim()
  if (!trimmed) return
  byThread.set(threadId, trimmed)
}

/** Stash a first prompt for a WORKSPACE (App's idle path); promoted on connect. */
export function stashWorkspaceFirstPrompt(workspaceId: string, text: string): void {
  const trimmed = text.trim()
  if (!trimmed) return
  byWorkspace.set(workspaceId, trimmed)
}

/**
 * Move the Workspace's stash onto the Thread its connect landed on. Called by
 * App's `applyConnectResult` with the auto-opened Thread. A no-op (false) when
 * nothing was stashed — which is every ordinary connect.
 */
export function promoteWorkspaceFirstPrompt(workspaceId: string, threadId: string): boolean {
  const text = byWorkspace.get(workspaceId)
  if (text === undefined) return false
  byWorkspace.delete(workspaceId)
  byThread.set(threadId, text)
  return true
}

/**
 * Take (destructively) the stashed first prompt for a Thread — called once by
 * the Conversation on mount. Destructive on purpose: the take is the send guard,
 * so a dev double-mount, a remount, or a later revisit of the Thread can never
 * fire the same opening prompt twice.
 */
export function takeThreadFirstPrompt(threadId: string): string | null {
  const text = byThread.get(threadId)
  if (text === undefined) return null
  byThread.delete(threadId)
  return text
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
