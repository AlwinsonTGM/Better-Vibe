import { useEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react'
import { ArrowUp, Folder, Loader2, Monitor, Plus, Terminal, Trash2, X } from 'lucide-react'
import { Glass, Button as GlassButton } from 'glisse'
import type { HostProbeResult, ListMetadataResult, ThreadModels } from '../../../../shared/ipc'
import { parseSshWorkspaceDir } from '../../../../shared/ssh-workspace'
import type { ConnectState } from '../../connection/routing'
import { cn } from '../../lib/utils'
import { Menu, MenuContent, MenuItem, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '../../ui/menu'
import { Button } from '../../ui/button'
import { ModelDropdown } from '../../model-picker/ModelDropdown'
import { Logo } from '../logo'
import { sessionGreetingWord } from '../greeting'
import {
  addHost,
  parseEnvLines,
  probeHost,
  removeHost,
  selectHost,
  setRemoteDir,
  useSessionHosts,
} from './session-hosts-store'

/**
 * The session stage (docs/specs/session-stage.md): the screen "New chat" routes to
 * and the first-open hero, rebuilt onto the official Vibe Desktop's home pattern
 * (adopted from its shipped strings — `session_greetings.*.start` /
 * `host_selector` / `select_project`). The one-line greeting carries TWO live
 * chips, exactly like the reference:
 *
 *   "Evening, let's start a [local session] in [Vibe Better Design] ×"
 *
 * — the SESSION-HOST chip (where the agent runs; Local today, SSH hosts next) and
 * the PROJECT chip (which folder it runs in; removable, and re-pickable from the
 * recents list). Below it, the composer: the model dropdown (the Workspace's
 * standing pick, applied when the first prompt mints the session) and send.
 *
 * No thread exists on this screen BY DESIGN: a thread is minted only when the
 * first prompt is sent (`onStartChat` → App's first-prompt seam), so clicking New
 * chat any number of times leaves zero thread rows behind. The agent itself is
 * PRE-WARMED (App connects the target Workspace on entry — ACP preload), and the
 * screen narrates that: a quiet "Starting agent…" line while the spawn +
 * handshake run, silence once warm.
 */

/** The label the host chip shows for the one host this phase ships. */
const LOCAL_HOST_LABEL = 'local session'

export function NewSessionScreen({
  workspaces,
  selectedWorkspaceId,
  connect,
  models,
  modelPick,
  opening,
  onStartChat,
  onOpenProject,
  onPickModel,
  onPickWorkspace,
  onClearWorkspace,
  onRetryConnect,
}: {
  /** Every persisted Workspace, for the project chip's picker menu. */
  workspaces: ListMetadataResult
  /** The project the session will start in, or null when the chip is cleared. */
  selectedWorkspaceId: string | null
  /** The target Workspace's connection state — the preload narrator + error rows. */
  connect: ConnectState
  /** The warm agent's advertised models, once connected (drives the dropdown). */
  models: ThreadModels | null
  /** The Workspace's persisted model pick (the dropdown's standing selection). */
  modelPick: string | null
  /** An Open-project dialog is in flight — busies the picker's "Open project…" row. */
  opening: boolean
  /** Submit the typed text — App starts the thread and sends the first prompt. */
  onStartChat: (text: string) => void
  /** Open a folder via the OS dialog (the picker menu's last row). */
  onOpenProject: () => void
  /** Record a model pick as the Workspace's standing intent. */
  onPickModel: (modelId: string) => void
  /** Pick the target project from the menu (also routes a sign-in through to it). */
  onPickWorkspace: (workspaceId: string) => void
  /** Clear the project chip — the "NO PROJECT" hero. */
  onClearWorkspace: () => void
  /** Retry a failed agent warm-up. */
  onRetryConnect: () => void
}): JSX.Element {
  const selected = workspaces.find((w) => w.id === selectedWorkspaceId) ?? null
  const connectNote = connectNoteFor(connect)
  const { selection, remoteDir } = useSessionHosts()
  const isRemote = selection.kind === 'ssh'
  const [addingHost, setAddingHost] = useState(false)
  // A remote session needs only a path; a local one needs a Workspace. This is the one
  // place the screen asks "can we start?", and the composer's send rides on it.
  const hasTarget = isRemote ? remoteDir.trim().length > 0 : selected !== null
  return (
    <HeroRoot>
      <HeroMark />
      <h1 className="flex flex-wrap items-center gap-x-2 gap-y-2 text-[34px] leading-[1.25] font-semibold tracking-[-0.6px] text-foreground">
        {sessionGreetingWord(new Date().getHours())}, let&rsquo;s start a{' '}
        <HostChip onAddHost={() => setAddingHost(true)} />
        {isRemote ? (
          <>
            {' '}
            in <RemoteDirChip />
          </>
        ) : selected ? (
          <>
            {' '}
            in{' '}
            <ProjectChip
              name={selected.displayName}
              onClear={onClearWorkspace}
              onPick={onPickWorkspace}
              workspaces={workspaces}
              selectedWorkspaceId={selectedWorkspaceId}
              onOpenProject={onOpenProject}
              opening={opening}
            />
          </>
        ) : null}
      </h1>
      {addingHost && <AddHostForm onClose={() => setAddingHost(false)} />}
      {!hasTarget && !isRemote && (
        <p className="-mt-3 text-[14px] text-muted-foreground">
          Select or create a project to start a session.
        </p>
      )}
      {connectNote && connectNote.kind === 'warming' && (
        <div className="-mt-3 flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Starting agent…
        </div>
      )}
      {connectNote && connectNote.kind === 'error' && (
        <div className="-mt-2 flex max-w-[560px] items-start gap-2 text-[13px] text-muted-foreground">
          <span className="min-w-0 flex-1">{connectNote.message}</span>
          <Button variant="ghost" size="sm" onClick={onRetryConnect}>
            Retry
          </Button>
        </div>
      )}
      {connectNote && connectNote.kind === 'needs-sign-in' && selected && (
        <div className="-mt-2 flex max-w-[560px] items-start gap-2 text-[13px] text-muted-foreground">
          <span className="min-w-0 flex-1">{connectNote.message}</span>
          <Button variant="ghost" size="sm" onClick={() => onPickWorkspace(selected.id)}>
            Sign in
          </Button>
        </div>
      )}
      <HeroComposer
        hasProject={hasTarget}
        models={models}
        modelPick={modelPick}
        onPickModel={onPickModel}
        onStartChat={onStartChat}
      />
    </HeroRoot>
  )
}

/** What the screen should narrate about the target Workspace's agent, if anything. */
function connectNoteFor(connect: ConnectState):
  | { kind: 'warming' }
  | { kind: 'error'; message: string }
  | { kind: 'needs-sign-in'; message: string }
  | null {
  switch (connect.status) {
    case 'connecting':
    case 'idle':
      return { kind: 'warming' }
    case 'error':
      return { kind: 'error', message: connect.message }
    case 'not-signed-in':
      return {
        kind: 'needs-sign-in',
        message: 'Mistral Vibe needs to sign in before this project can start a session.',
      }
    default:
      return null
  }
}

/**
 * The session-host chip: WHERE the agent runs. Phase 1 shipped one option (Local, the
 * agent spawned on this machine); phase 2 adds the configured SSH hosts and the form that
 * creates them (docs/specs/session-stage.md).
 *
 * Same Menu primitive, same radio semantics (aria "Select session host", per the
 * reference's `host_selector.aria_label`), same chip look — the reference's placement chip
 * carrying the host's own label, so a remote session never masquerades as a local one. The
 * icon flips to a terminal for a remote host: at a glance, an agent on a phone is not an
 * agent on your desk.
 *
 * The add-form is INLINE (below the headline, not inside the menu): typing a launch command
 * inside a menu popup fights base-ui's roving focus and closes on the first stray click.
 */
function HostChip({ onAddHost }: { onAddHost: () => void }): JSX.Element {
  const { hosts, selection } = useSessionHosts()
  const selectedHost =
    selection.kind === 'ssh' ? (hosts.find((host) => host.id === selection.hostId) ?? null) : null
  return (
    <Menu>
      <MenuTrigger
        render={
          <button
            type="button"
            aria-label="Select session host"
            title="Select session host"
            className={chipInHeadlineClass}
          />
        }
      >
        {selectedHost ? (
          <Terminal className="size-4 shrink-0" aria-hidden />
        ) : (
          <Monitor className="size-4 shrink-0" aria-hidden />
        )}
        <span className="max-w-[220px] truncate">{selectedHost?.label ?? LOCAL_HOST_LABEL}</span>
      </MenuTrigger>
      <MenuContent align="start">
        <MenuRadioGroup
          value={selectedHost ? `ssh:${selectedHost.id}` : 'local'}
          onValueChange={(value) => {
            const next = String(value)
            selectHost(
              next === 'local' ? { kind: 'local' } : { kind: 'ssh', hostId: next.slice('ssh:'.length) },
            )
          }}
        >
          <MenuRadioItem value="local">Local</MenuRadioItem>
          {hosts.map((host) => (
            <MenuRadioItem key={host.id} value={`ssh:${host.id}`}>
              <span className="block max-w-[220px] truncate">{host.label}</span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
        <MenuItem onClick={onAddHost}>
          <span className="flex items-center gap-1.5">
            <Plus className="size-3.5" aria-hidden />
            Add SSH host…
          </span>
        </MenuItem>
        {selectedHost && (
          <MenuItem onClick={() => void removeHost(selectedHost.id)}>
            <span className="flex items-center gap-1.5">
              <Trash2 className="size-3.5" aria-hidden />
              Remove {selectedHost.label}
            </span>
          </MenuItem>
        )}
      </MenuContent>
    </Menu>
  )
}

/**
 * The remote-directory chip: the PROJECT chip's counterpart when the host is remote.
 *
 * A remote project is not in the recents list yet (it becomes one the moment its first
 * session starts), so there is nothing to pick from — the path is typed. Free text, `~` by
 * default: it is a path on ANOTHER machine, and the only thing that can validate it is that
 * machine's shell (the launch line `cd`s into it, so a wrong path fails loudly on connect
 * instead of quietly landing somewhere else). The workspace picker is hidden while this is
 * showing.
 */
function RemoteDirChip(): JSX.Element {
  const { remoteDir } = useSessionHosts()
  return (
    <span className={cn(chipInHeadlineClass, 'cursor-text')}>
      <Terminal className="size-4 shrink-0" aria-hidden />
      <input
        value={remoteDir}
        onChange={(event) => setRemoteDir(event.target.value)}
        aria-label="Remote directory"
        title="Remote directory on this host"
        placeholder="~"
        spellCheck={false}
        className="w-[18ch] min-w-[6ch] bg-transparent font-mono text-[14px] outline-none placeholder:text-muted-foreground"
      />
    </span>
  )
}

/**
 * The add-SSH-host form (phase 2): label, ssh alias, optional launch command, optional
 * shell command, optional `KEY=VALUE` env lines, and an explicit "Test connection".
 *
 * Every field earns its place by a real device:
 *  - `sshAlias` — an `~/.ssh/config` alias, so user/port/key stay in the file that owns them.
 *  - `launchCommand` — the proot case (`proot-distro login ubuntu -- bash -c '…'`), where the
 *    `vibe-acp` a session runs is not the one on the plain PATH. When a `shellCommand` is
 *    also set, this is the INNER launch inside that environment — the plain default
 *    (`exec vibe-acp`) is already right.
 *  - `shellCommand` — the SAME proot case for everything the app runs on the host: the
 *    session line (exports, cd, launch), the probe, and file read/write all compose as
 *    `<shellCommand> '<command>'`, so the agent's paths (`/root/…`) resolve in the
 *    filesystem the agent uses. Without it they run in the outer shell.
 *  - `env` — hosts with no keyring, where the API key has to be exported into the remote shell.
 *
 * The probe is EXPLICIT (a button, never on submit or on select): a wrong alias costs a
 * ConnectTimeout, and a proot host can legitimately fail the plain lookup while its sessions
 * work. Its result is a status ROW, not a dialog — nothing here is modal, and saving never
 * waits for a probe.
 */
function AddHostForm({ onClose }: { onClose: () => void }): JSX.Element {
  const [label, setLabel] = useState('')
  const [sshAlias, setSshAlias] = useState('')
  const [launchCommand, setLaunchCommand] = useState('')
  const [shellCommand, setShellCommand] = useState('')
  const [envText, setEnvText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [probe, setProbe] = useState<HostProbeResult | null>(null)
  const [saved, setSaved] = useState<{ id: string; label: string } | null>(null)

  async function save(): Promise<void> {
    setBusy(true)
    setError(null)
    setProbe(null)
    const env = parseEnvLines(envText)
    try {
      const host = await addHost({
        label,
        sshAlias,
        ...(launchCommand.trim() ? { launchCommand: launchCommand.trim() } : {}),
        ...(shellCommand.trim() ? { shellCommand: shellCommand.trim() } : {}),
        ...(env ? { env } : {}),
      })
      setSaved({ id: host.id, label: host.label })
    } catch (err) {
      // `hostsAdd` rejects with the reason (a blank alias, a leading `-`, a bad env key);
      // show it here while the form is still open.
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="w-full max-w-[560px] rounded-lg border border-border bg-secondary/70 p-3 text-[13px] text-foreground">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">Add an SSH host</span>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close the host form">
          <X className="size-3.5" aria-hidden />
        </Button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <HostField label="Label">
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Termux"
            className={hostInputClass}
          />
        </HostField>
        <HostField label="ssh alias">
          <input
            value={sshAlias}
            onChange={(event) => setSshAlias(event.target.value)}
            placeholder="termux"
            spellCheck={false}
            className={cn(hostInputClass, 'font-mono')}
          />
        </HostField>
      </div>
      <div className="mt-2">
        <HostField label="Launch command (optional — defaults to `exec vibe-acp`)">
          <input
            value={launchCommand}
            onChange={(event) => setLaunchCommand(event.target.value)}
            placeholder="proot-distro login ubuntu -- bash -c 'cd . && exec vibe-acp'"
            spellCheck={false}
            className={cn(hostInputClass, 'font-mono')}
          />
        </HostField>
      </div>
      <div className="mt-2">
        <HostField label="Shell command (optional — opens the agent's environment; set for proot hosts, e.g. `proot-distro login ubuntu -- bash -c`)">
          <input
            value={shellCommand}
            onChange={(event) => setShellCommand(event.target.value)}
            placeholder="proot-distro login ubuntu -- bash -c"
            spellCheck={false}
            className={cn(hostInputClass, 'font-mono')}
          />
        </HostField>
      </div>
      <div className="mt-2">
        <HostField label="Environment (optional, one KEY=VALUE per line)">
          <textarea
            value={envText}
            onChange={(event) => setEnvText(event.target.value)}
            rows={2}
            placeholder="MISTRAL_API_KEY=…"
            spellCheck={false}
            className={cn(hostInputClass, 'resize-y font-mono')}
          />
        </HostField>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !label.trim() || !sshAlias.trim()}
          onClick={() => void save()}
        >
          Save host
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={!saved || busy}
          title={saved ? 'Run `vibe-acp --version` over ssh' : 'Save the host first'}
          onClick={() => {
            if (!saved) return
            setBusy(true)
            void probeHost(saved.id)
              .then(setProbe)
              .finally(() => setBusy(false))
          }}
        >
          Test connection
        </Button>
        {saved && <span className="text-muted-foreground">Saved as {saved.label}.</span>}
      </div>
      {probe && (
        <div className="mt-2 text-[12px]">
          <span className={probe.ok ? 'text-primary' : 'text-muted-foreground'}>
            {probe.ok
              ? `Connected — ${probe.vibeAcpVersion ?? 'vibe-acp answered'}`
              : `Could not connect — ${probe.error ?? 'no answer'}`}
          </span>
        </div>
      )}
      {error && <div className="mt-2 text-[12px] text-destructive">{error}</div>}
    </div>
  )
}

/** One labelled field inside the add-host form. */
function HostField({ label, children }: { label: string; children: React.ReactNode }): JSX.Element {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[12px] text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

/** The form fields' shared look — the app's input surface at form scale. */
const hostInputClass =
  'w-full rounded-md border border-border bg-sidebar px-2 py-1 text-[13px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1'

/**
 * The project chip: WHICH folder the session runs in. A pill naming the project
 * with its own × (the reference's removable project chip); clicking (not the ×)
 * re-opens the picker — the recents list with the current one checked, plus
 * "Open project…" for a folder that isn't a Workspace yet.
 */
function ProjectChip({
  name,
  onClear,
  onPick,
  workspaces,
  selectedWorkspaceId,
  onOpenProject,
  opening,
}: {
  name: string
  onClear: () => void
  onPick: (workspaceId: string) => void
  workspaces: ListMetadataResult
  selectedWorkspaceId: string | null
  onOpenProject: () => void
  opening: boolean
}): JSX.Element {
  // A remote Workspace is persisted with its synthetic `ssh://…` dir and appears in recents
  // like any other — the terminal icon is how the list says "this one lives elsewhere" so a
  // user does not confuse two Projects both named `work`.
  const isRemoteWorkspace = workspaces.some(
    (workspace) => workspace.id === selectedWorkspaceId && parseSshWorkspaceDir(workspace.dir) !== null,
  )
  return (
    <span className={cn(chipInHeadlineClass, 'group/chip')}>
      <Menu>
        <MenuTrigger
          render={
            <button
              type="button"
              aria-label="Select project"
              title="Select project"
              className="flex min-w-0 items-center gap-1.5"
            />
          }
        >
          {isRemoteWorkspace ? (
            <Terminal className="size-4 shrink-0" aria-hidden />
          ) : (
            <Folder className="size-4 shrink-0" aria-hidden />
          )}
          <span className="truncate">{name}</span>
        </MenuTrigger>
        <MenuContent align="start" className="max-h-[320px] overflow-y-auto">
          <MenuRadioGroup value={selectedWorkspaceId ?? ''} onValueChange={(id) => onPick(String(id))}>
            {workspaces.map((workspace) => (
              <MenuRadioItem key={workspace.id} value={workspace.id}>
                <span className="flex items-center gap-1.5">
                  {parseSshWorkspaceDir(workspace.dir) && (
                    <Terminal className="size-3.5 shrink-0" aria-hidden />
                  )}
                  <span className="block max-w-[220px] truncate">{workspace.displayName}</span>
                </span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          <MenuItem onClick={onOpenProject} disabled={opening}>
            <span className="flex items-center gap-1.5">
              <Plus className="size-3.5" aria-hidden />
              {opening ? 'Opening…' : 'Open project…'}
            </span>
          </MenuItem>
        </MenuContent>
      </Menu>
      <button
        type="button"
        aria-label={`Clear ${name}`}
        title={`Clear ${name}`}
        className="rounded-sm p-0.5 text-muted-foreground opacity-0 transition-opacity group-hover/chip:opacity-100 focus-visible:opacity-100 hover:text-foreground"
        onClick={onClear}
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </span>
  )
}

/**
 * The hero composer (moved from EmptyState's idle hero): a glisse Glass card with
 * an auto-growing textarea and the model dropdown + send in its bottom row — the
 * reference's composer minus its hint line (the reference shows none, and the old
 * `⏎ starts a live thread…` note is gone). Enter sends (IME-guarded), Shift+Enter
 * breaks the line; the send stays disabled until there is BOTH a project and text.
 */
function HeroComposer({
  hasProject,
  models,
  modelPick,
  onPickModel,
  onStartChat,
}: {
  hasProject: boolean
  models: ThreadModels | null
  modelPick: string | null
  onPickModel: (modelId: string) => void
  onStartChat: (text: string) => void
}): JSX.Element {
  const [text, setText] = useState('')
  const taRef = useRef<HTMLTextAreaElement>(null)

  // Auto-grow with the text, capped before it crowds the hero.
  useEffect(() => {
    const el = taRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [text])

  function submit(): void {
    const trimmed = text.trim()
    if (!trimmed || !hasProject) return
    setText('')
    onStartChat(trimmed)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  // The dropdown reads the Workspace's STANDING pick as its current (the pick the
  // first prompt carries into the minted session); without a warm agent yet there
  // are no advertised models to list, so the chip stays hidden until warm.
  const standingModels = models
    ? { ...models, currentModelId: modelPick ?? models.currentModelId }
    : null

  return (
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
        placeholder={hasProject ? 'What do you want to build?' : 'Pick a project to start a session'}
        className="max-h-[180px] w-full resize-none border-0 bg-transparent px-1.5 py-0.5 text-[15px] leading-6 text-foreground outline-none placeholder:text-muted-foreground"
      />
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          {standingModels && (
            <ModelDropdown models={standingModels} disabled={false} onSelect={onPickModel} />
          )}
        </div>
        <GlassButton
          variant="filled"
          icon={<ArrowUp className="size-4" aria-hidden />}
          aria-label="Send message"
          disabled={!text.trim() || !hasProject}
          onClick={submit}
          className={text.trim() && hasProject ? undefined : 'opacity-35'}
        />
      </div>
    </Glass>
  )
}

/**
 * The hero's outer shell: the aurora the glass sits over (glisse bends what is
 * behind it, so the hero paints something worth bending — the palette's own
 * key-light spectrum), and the left-aligned column the reference welcome screen
 * uses, slightly above optical center. The `data-session-stage` handle scopes e2e
 * assertions to THIS screen — the ACP preload keeps a connected Workspace's
 * composer mounted (hidden) behind the stage, and its Send button must not
 * collide with the stage's own.
 */
export function HeroRoot({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <div className="relative h-full" data-session-stage="">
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

/** The liquid-glass Mistral mark, hero-sized. */
export function HeroMark(): JSX.Element {
  return <Logo size={104} />
}

/** The shared chip look for the headline's inline controls (host + project). */
const chipInHeadlineClass =
  'inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/80 px-3 py-1.5 ' +
  'text-[15px] font-medium text-secondary-foreground align-middle transition-colors ' +
  'hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2'
