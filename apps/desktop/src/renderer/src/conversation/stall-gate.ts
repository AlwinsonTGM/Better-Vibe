/**
 * The stall gate for the "Turn stuck?" escape hatch (#16 item 2).
 *
 * The button used to mount with the turn, so a healthy stream read as an alarm: the
 * transcript said "Working for 1s" and an amber "Turn stuck? End it and re-enable input"
 * chip sat under it, inviting the user to kill a turn that was working fine. A wedged
 * turn and a slow one differ only in SILENCE, so the gate measures silence — the time
 * since the conversation last did anything — and opens at {@link STALL_THRESHOLD_MS}.
 * Long enough that a streaming answer never trips it, short enough that a genuinely
 * wedged turn (a dismissed permission prompt, a `session/prompt` that never resolves)
 * still offers the way out without the user reaching for the window controls.
 *
 * Pure: the caller supplies the elapsed silence, so the decision is testable without a
 * clock (`stall-gate.test.ts`).
 */

/** How long a running turn may sit silent before the escape hatch appears. */
export const STALL_THRESHOLD_MS = 6000

/**
 * How often the mounted chip re-reads the clock while a turn runs. Coarse on purpose:
 * the gate only has to be right to within half a second, and this drives a subtree that
 * renders nothing until the threshold is crossed.
 */
export const STALL_POLL_MS = 500

/**
 * Does the escape hatch belong on screen? Only for a turn that is still open AND has been
 * silent for the whole threshold. A non-finite or negative `idleMs` (a clock that went
 * backwards, a first render before any reading) never opens the gate.
 */
export function isStalledTurn(
  active: boolean,
  idleMs: number,
  thresholdMs = STALL_THRESHOLD_MS,
): boolean {
  if (!active) return false
  return Number.isFinite(idleMs) && idleMs >= thresholdMs
}
