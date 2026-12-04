import { useEffect, useRef, useState, type JSX } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button as GlassButton } from 'glisse'
import type { ListMetadataResult, ThreadModels, VibeDetectResult } from '../../../shared/ipc'
import { INSTALL_COMMAND, INSTALL_DOCS_URL, INSTALL_HINT } from '../../../shared/install-guidance'
import { Button } from '../ui/button'
import { CodeText } from '../ui/code-text'
import { Environment } from '../settings/Environment'
import type { FirstRunState } from './first-run'
import { HeroMark, HeroRoot } from './new-session/NewSessionScreen'
import { NewSessionScreen } from './new-session/NewSessionScreen'
import { greetingForHour } from './greeting'
import { Logo } from './logo'
import type { ConnectState } from '../connection/routing'

/**
 * The first-run / empty outlet, now a ROUTER over {@link FirstRunState} (docs/specs/
 * session-stage.md): `needs-install` and `no-workspaces` keep their dedicated
 * first-run surfaces, and `idle` — the state with the toolchain present and
 * Workspaces existing — is the NEW-SESSION SCREEN itself (the session stage:
 * greeting + host/project chips + composer). The hero visuals (HeroRoot/HeroMark)
 * live with the screen; the first-run branches reuse them so first run doesn't
 * look like an afterthought.
 */
export function EmptyState({
  state,
  detect,
  loading,
  opening,
  workspaces,
  selectedWorkspaceId,
  connect,
  models,
  modelPick,
  onStartChat,
  onRecheck,
  onOpenProject,
  onPickModel,
  onPickWorkspace,
  onClearWorkspace,
  onRetryConnect,
}: {
  state: FirstRunState
  detect: VibeDetectResult | null
  loading: boolean
  opening: boolean
  /** Every persisted Workspace — the session screen's project picker list. */
  workspaces: ListMetadataResult
  /** The project the session will start in, or null when cleared ("NO PROJECT"). */
  selectedWorkspaceId: string | null
  /** The target Workspace's connection state (the screen narrates the warm-up). */
  connect: ConnectState
  /** The warm agent's advertised models, once connected (drives the dropdown). */
  models: ThreadModels | null
  /** The Workspace's persisted model pick. */
  modelPick: string | null
  /** Submit the typed text — App starts the thread and sends the first prompt. */
  onStartChat: (text: string) => void
  onRecheck: () => void
  onOpenProject: () => void
  /** Record a model pick as the Workspace's standing intent. */
  onPickModel: (modelId: string) => void
  /** Pick the target project from the session screen's picker. */
  onPickWorkspace: (workspaceId: string) => void
  /** Clear the project chip. */
  onClearWorkspace: () => void
  /** Retry a failed agent warm-up. */
  onRetryConnect: () => void
}): JSX.Element {
  if (state === 'needs-install') {
    return (
      <div className="flex max-w-[460px] flex-col items-start gap-3">
        <Logo size={28} />
        <div className="text-[15px] font-semibold text-foreground">
          Install Mistral Vibe to get started
        </div>
        {/* Same canonical copy as the spawn-error hint + the persistent banner
            (shared/install-guidance) — one root cause, one message. */}
        <p className="hint">
          Better-Vibe drives the <code>vibe-acp</code> ACP server. <CodeText text={INSTALL_HINT} />{' '}
          <a className="underline" href={INSTALL_DOCS_URL} target="_blank" rel="noreferrer">
            Install guide
          </a>
        </p>
        <Environment detect={detect} loading={loading} onRecheck={onRecheck} />
      </div>
    )
  }
  if (state === 'no-workspaces') {
    // Same hero shape as the session screen (logo + big left-aligned headline over
    // the aurora) so first run doesn't look like an afterthought; the CLI install
    // steps ride along in a quiet card.
    return (
      <HeroRoot>
        <HeroMark />
        <HeroGreeting />
        <h1 className="text-[37px] font-semibold tracking-[-0.6px] text-foreground">
          Open a <span className="text-primary">project</span> to begin
        </h1>
        <p className="hint">
          Each project runs its own Mistral Vibe agent — open one to start your first thread.
        </p>
        <GlassButton variant="filled" size="lg" disabled={opening} onClick={onOpenProject}>
          {opening ? 'Connecting…' : 'Open project'}
        </GlassButton>
        <div className="mt-2 w-full max-w-[500px] rounded-lg border border-border bg-secondary px-4 py-3.5 text-left">
          <div className="text-[13px] font-semibold text-foreground">New to Mistral Vibe?</div>
          <ol className="mt-2 flex flex-col gap-2 text-[13px] text-muted-foreground">
            <li className="flex flex-col gap-1">
              <span>1. Install the CLI:</span>
              <span className="flex items-center gap-1.5 rounded-md border border-border bg-sidebar py-0.5 pr-0.5 pl-2">
                <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground">
                  {INSTALL_COMMAND}
                </code>
                <CopyCommandButton text={INSTALL_COMMAND} />
              </span>
            </li>
            <li>
              2. Run <CodeText text="`vibe`" /> once to sign in
            </li>
          </ol>
          <a
            className="mt-2 inline-block text-[12px] text-primary underline-offset-2 hover:underline"
            href={INSTALL_DOCS_URL}
            target="_blank"
            rel="noreferrer"
          >
            Install guide
          </a>
        </div>
      </HeroRoot>
    )
  }
  // idle — the session stage (the new-session screen owns the layout).
  return (
    <NewSessionScreen
      workspaces={workspaces}
      selectedWorkspaceId={selectedWorkspaceId}
      connect={connect}
      models={models}
      modelPick={modelPick}
      opening={opening}
      onStartChat={onStartChat}
      onOpenProject={onOpenProject}
      onPickModel={onPickModel}
      onPickWorkspace={onPickWorkspace}
      onClearWorkspace={onClearWorkspace}
      onRetryConnect={onRetryConnect}
    />
  )
}

/** The time-of-day greeting line ("Late night", per the reference). */
function HeroGreeting(): JSX.Element {
  return (
    <div className="text-[12px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
      {greetingForHour(new Date().getHours())}
    </div>
  )
}

/**
 * The install-command copy control: icon flips to a check for a beat on success
 * (title flips to "Failed to copy" on a rejected clipboard write — never silent).
 * Same StrictMode-safe mounted guard as the transcript's MessageCopyButton (#263):
 * set true in SETUP, not just the initializer, or dev's mount rehearsal leaves it
 * false forever and every click silently bails.
 */
function CopyCommandButton({ text }: { text: string }): JSX.Element {
  const [feedback, setFeedback] = useState<'copied' | 'failed' | null>(null)
  const timeoutRef = useRef<number | null>(null)
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    }
  }, [])
  function onCopy(): void {
    navigator.clipboard.writeText(text).then(
      () => showFeedback('copied'),
      () => showFeedback('failed'),
    )
  }
  function showFeedback(next: 'copied' | 'failed'): void {
    if (!mountedRef.current) return
    setFeedback(next)
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    timeoutRef.current = window.setTimeout(() => {
      if (mountedRef.current) setFeedback(null)
    }, 1500)
  }
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      className="flex-none"
      onClick={onCopy}
      aria-label="Copy install command"
      title={feedback === 'failed' ? 'Failed to copy' : 'Copy'}
    >
      {feedback === 'copied' ? (
        <Check className="size-3.5 text-success" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
    </Button>
  )
}
