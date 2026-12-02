import { useEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react'
import { ArrowUp, Check, Copy, Monitor } from 'lucide-react'
import { Glass, Button as GlassButton } from 'glisse'
import type { VibeDetectResult } from '../../../shared/ipc'
import { INSTALL_COMMAND, INSTALL_DOCS_URL, INSTALL_HINT } from '../../../shared/install-guidance'
import { Button } from '../ui/button'
import { CodeText } from '../ui/code-text'
import { Environment } from '../settings/Environment'
import { Logo } from './logo'
import { heroHeadline } from './hero-headline'
import { greetingForHour } from './greeting'
import type { FirstRunState } from './first-run'

/**
 * The first-run / empty outlet shown when nothing is connected or selected (#49).
 * Driven by the pure `firstRunState`: when `vibe` / `vibe-acp` is missing the env
 * status is surfaced PROMINENTLY here (the user can't proceed until it's
 * installed); when the toolchain's present but no Workspaces exist it nudges
 * Open-project; once everything's set up it's the NEW-CHAT HERO, modeled on the
 * reference Vibe Desktop welcome screen: the liquid-glass Mistral mark, a
 * time-of-day greeting, and — the point of the redesign — a composer input that
 * actually starts the chat right away (Enter sends; App routes the text through
 * the first-prompt handoff so the turn runs the moment a Thread exists).
 */
export function EmptyState({
  state,
  detect,
  loading,
  opening,
  workspaceName,
  chatTargetName = null,
  onStartChat,
  onRecheck,
  onOpenProject,
}: {
  state: FirstRunState
  detect: VibeDetectResult | null
  loading: boolean
  opening: boolean
  /** The selected Workspace's name, emphasized in the idle hero headline (or null). */
  workspaceName: string | null
  /** The Workspace the hero input will start the thread in (its display name). */
  chatTargetName?: string | null
  /** Idle hero: submit the typed text — App starts the thread and sends it. */
  onStartChat?: (text: string) => void
  onRecheck: () => void
  onOpenProject: () => void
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
    // Same hero shape as the idle state below (logo + greeting + big headline,
    // left-aligned over the aurora) so first run doesn't look like an
    // afterthought; the CLI install steps ride along in a quiet card.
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
  // idle — the new-chat hero. `heroHeadline` stays the pure source of the
  // headline; the greeting leads it, and the glass composer answers it.
  const headline = heroHeadline(workspaceName)
  return (
    <HeroRoot>
      <HeroMark />
      <HeroGreeting />
      <h1 className="text-[37px] font-semibold tracking-[-0.6px] text-foreground">
        {headline.lead}
        {headline.name && <span className="text-primary">{headline.name}</span>}
        {headline.tail}
      </h1>
      {onStartChat ? (
        <HeroComposer targetName={chatTargetName} onStartChat={onStartChat} />
      ) : (
        <p className="hint">
          Select a thread from the sidebar to view it, or open a project to start a live agent.
        </p>
      )}
    </HeroRoot>
  )
}

/**
 * The hero's outer shell: the aurora the glass sits over (glisse bends what is
 * behind it, so the hero paints something worth bending — the palette's own
 * key-light spectrum), and the left-aligned column the reference welcome screen
 * uses, slightly above optical center.
 */
function HeroRoot({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <div className="relative h-full">
      <div
        aria-hidden
        data-glisse-backdrop=""
        className="liquid-aurora pointer-events-none absolute inset-0"
      />
      <div className="relative ml-[clamp(40px,12%,200px)] flex h-full w-[min(720px,62%)] flex-col justify-center gap-6 pb-[6vh]">
        {children}
      </div>
    </div>
  )
}

/** The liquid-glass Mistral mark, hero-sized (vision pass: 56 read quiet, 96
 *  better, 104 carries the hero against a 37px headline). */
function HeroMark(): JSX.Element {
  return <Logo size={104} />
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
 * The hero composer: a glisse Glass card (the same material as the rest of the
 * liquid-glass wave) holding an auto-growing textarea, a chip naming the
 * Workspace the thread will start in, and the send action. Enter sends (IME
 * composition guarded), Shift+Enter breaks the line. Submitting hands the text
 * UP to App (`onStartChat`), which starts the Thread and runs the turn — the
 * user can chat right away, before any Thread exists.
 */
function HeroComposer({
  targetName,
  onStartChat,
}: {
  targetName: string | null
  onStartChat: (text: string) => void
}): JSX.Element {
  const [text, setText] = useState('')
  const taRef = useRef<HTMLTextAreaElement>(null)

  // Auto-grow with the text: the reference box is a quiet ~85px at rest and
  // stretches for long prompts, capped before it crowds the hero.
  useEffect(() => {
    const el = taRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [text])

  function submit(): void {
    const trimmed = text.trim()
    if (!trimmed) return
    setText('')
    onStartChat(trimmed)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <Glass
        variant="regular"
        className="liquid-composer flex flex-col gap-2.5 p-3.5"
        style={{ borderRadius: 'calc(var(--bv-v2-r-lg, 10px) + 6px)' }}
      >
        <textarea
          ref={taRef}
          autoFocus
          aria-label="Start a new chat"
          rows={2}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="What do you want to build?"
          className="max-h-[180px] w-full resize-none border-0 bg-transparent px-1.5 py-0.5 text-[15px] leading-6 text-foreground outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-md border border-border bg-secondary/70 px-2.5 py-1 text-[12px] text-secondary-foreground">
            <Monitor className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{targetName ?? 'New thread'}</span>
          </span>
          <GlassButton
            variant="filled"
            icon={<ArrowUp className="size-4" aria-hidden />}
            aria-label="Send message"
            disabled={!text.trim()}
            onClick={submit}
            className={text.trim() ? undefined : 'opacity-35'}
          />
        </div>
      </Glass>
      <p className="hint text-left">
        ⏎ starts a live thread{targetName ? ` in ${targetName}` : ''}. Or pick a thread from the
        sidebar.
      </p>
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
