import { useEffect, useRef, useState, type JSX } from 'react'
import { STALL_POLL_MS, isStalledTurn } from './stall-gate'

/**
 * The escape hatch for a wedged turn (carry-over #4), now gated on silence (#16 item 2).
 *
 * Rendering is the caller's job (`Conversation` mounts this only while `isProcessing`):
 * this component owns the second question — has the turn gone quiet — and the answer
 * comes from `stall-gate.ts`. `activity` is the conversation state object: the reducer
 * hands back a new one per event, so any chunk, tool update, permission request or usage
 * reading restarts the silence window and closes the gate again. Even while the gate is
 * open the parent re-renders with fresh state each time the agent speaks, which is why
 * the window lives in a ref rather than in the poll.
 *
 * The chip fades in on the motion layer's `micro` spring (`styles.css` `.recover`), so it
 * arrives like the rest of the app instead of blinking into existence. It is unmounted
 * while the gate is closed, so there is nothing to animate out — and at motion tier `off`
 * or under `prefers-reduced-motion` the enter animation collapses to one frame.
 *
 * `.conv-measure` is what aligns it with the Composer: `.conv` is the full-width column,
 * so an unwrapped control sits flush against the window edge while everything else caps
 * to the centered 830px measure.
 */
export function TurnRecovery({
  activity,
  onRecover,
}: {
  /** The conversation state; a new identity means the turn is doing something. */
  activity: unknown
  onRecover: () => void
}): JSX.Element | null {
  const lastActivityRef = useRef(Date.now())
  const [idleMs, setIdleMs] = useState(0)

  useEffect(() => {
    lastActivityRef.current = Date.now()
    setIdleMs(0)
  }, [activity])

  // One poller for the life of the turn. Nothing else can notice silence, and tearing it
  // down once the gate is open would only save a re-render of this two-element subtree.
  useEffect(() => {
    const id = window.setInterval(() => {
      setIdleMs(Date.now() - lastActivityRef.current)
    }, STALL_POLL_MS)
    return () => window.clearInterval(id)
  }, [])

  if (!isStalledTurn(true, idleMs)) return null

  return (
    <div className="conv-measure">
      <button className="recover" onClick={onRecover}>
        Turn stuck? End it and re-enable input ▶
      </button>
    </div>
  )
}
