import { useCallback, useEffect, useRef, useState, type JSX } from 'react'
import type { RemoteControlStatus } from '../../../shared/ipc'
import { cn } from '../lib/utils'
import { Button } from '../ui/button'
import {
  addressTag,
  describeRemoteControl,
  orderedAddresses,
  REMOTE_CONTROL_WARNING,
} from './remote-control-copy'

/**
 * Settings > Remote control (session-stage phase 3): the ONLY activation of the
 * phone listener.
 *
 * The shape follows the cards above it — a bordered panel, a one-line state, the
 * control that changes it — and the state shown is always main's CONFIRMED answer,
 * never an optimistic flip: enabling is a real socket bind that can fail (a port
 * already in use), and a toggle that lied about that would be worse than no
 * toggle. The URL carries the token, so it is also the thing to copy; the token
 * is repeated on its own line for a phone whose page is already open.
 *
 * Deliberately not here: a QR code. It is the obvious next step (ADR-0025's
 * pairing design), but it needs a QR encoder — a dependency — and typing 12
 * characters of URL is still cheaper than the merge risk of adding one in this
 * slice.
 *
 * No `remote-control:status` push channel either: the state can only change from
 * this card (there is no tray item, no menu action, no other window), so a
 * one-shot read on mount plus the confirmed reply from each toggle is the whole
 * state machine — the same shape `About` and `ThemeControl` use. A push would be
 * a second source of truth for a value nothing else can write.
 */
export function RemoteControl(): JSX.Element {
  const [status, setStatus] = useState<RemoteControlStatus | null>(null)
  const [pending, setPending] = useState(false)
  // A failed invoke (main threw) is not the same as a refusal (bind failed): the
  // refusal arrives as `status.error`, this is the "could not reach main" case.
  const [invokeError, setInvokeError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void window.api
      .remoteControlStatus()
      .then((next) => {
        if (active) setStatus(next)
      })
      .catch((cause: unknown) => {
        console.error('[remote-control] status failed:', cause)
        if (active) setInvokeError('Could not read the remote control state.')
      })
    return () => {
      active = false
    }
  }, [])

  const setEnabled = useCallback(async (enabled: boolean) => {
    setPending(true)
    setInvokeError(null)
    try {
      setStatus(await window.api.remoteControlSetEnabled(enabled))
    } catch (cause) {
      console.error('[remote-control] toggle failed:', cause)
      setInvokeError('Could not change the remote control state.')
    } finally {
      setPending(false)
    }
  }, [])

  const enabled = status?.enabled ?? false
  const addresses = status ? orderedAddresses(status) : []

  return (
    <div className="flex flex-col gap-2.5 rounded-[9px] border border-border p-3">
      <div className="flex items-center gap-2 text-[13px]">
        <span className="font-semibold text-foreground">Remote control</span>
        <span className="flex-1" />
        <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Remote control">
          {[false, true].map((option) => (
            <button
              key={option ? 'on' : 'off'}
              type="button"
              disabled={pending || status === null}
              onClick={() => void setEnabled(option)}
              aria-pressed={enabled === option}
              className={cn(
                'px-2.5 py-1 text-[13px] transition-colors disabled:opacity-50',
                enabled === option ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-primary',
              )}
            >
              {option ? 'On' : 'Off'}
            </button>
          ))}
        </div>
      </div>

      <p className="text-[13px] text-muted-foreground">{describeRemoteControl(status)}</p>
      {invokeError ? (
        <p className="text-[12px] text-destructive" role="alert">
          {invokeError}
        </p>
      ) : null}

      {enabled && addresses.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {addresses.map((address) => (
            <li key={address.host} className="flex items-center gap-2">
              <CopyButton value={address.url} label="Copy link" />
              <code className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">{address.url}</code>
              {addressTag(address) ? (
                <span className="shrink-0 rounded-full border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                  {addressTag(address)}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {status ? (
        <div className="flex items-center gap-2">
          <CopyButton value={status.token} label="Copy token" />
          <code className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground">{status.token}</code>
        </div>
      ) : null}

      <p className="text-[12px] leading-normal text-muted-foreground">{REMOTE_CONTROL_WARNING}</p>
    </div>
  )
}

/** How long the click feedback stays up — the same beat the message copy uses. */
const COPY_FEEDBACK_MS = 1200

/**
 * One clipboard write with visible feedback, because a silent copy is
 * indistinguishable from a broken one. The clipboard can reject (an unfocused
 * document, a locked-down permission): that says so rather than nothing.
 */
function CopyButton({ value, label }: { value: string; label: string }): JSX.Element {
  const [feedback, setFeedback] = useState<'copied' | 'failed' | null>(null)
  const timeoutRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    }
  }, [])

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(value)
      setFeedback('copied')
    } catch (cause) {
      console.error('[remote-control] clipboard write failed:', cause)
      setFeedback('failed')
    }
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    timeoutRef.current = window.setTimeout(() => setFeedback(null), COPY_FEEDBACK_MS)
  }

  return (
    <Button variant="outline" size="xs" onClick={() => void copy()}>
      {feedback === 'copied' ? 'Copied' : feedback === 'failed' ? 'Failed' : label}
    </Button>
  )
}
