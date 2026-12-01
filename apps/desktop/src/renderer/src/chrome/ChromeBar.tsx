import { useState, type JSX, type MouseEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronsUpDown,
  Copy,
  GitBranch,
  Menu as MenuIcon,
  Minus,
  Monitor,
  PanelLeft,
  Search,
  Square,
  Sparkles,
  SquarePen,
  Settings,
  X,
} from 'lucide-react'
import type { ListMetadataResult } from '../../../shared/ipc'
import type { NavState } from '../shell/nav-reducer'
import type { UnifiedThreadRow } from '../shell/unified-threads'
import type { WorkspaceFlags } from '../shell/workspace-nav'
import { cn } from '../lib/utils'
import { IconButton } from '../ui/icon-button'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '../ui/menu'
import {
  chromePlatformOf,
  handlesBarDoubleClick,
  isInteractiveChromeTarget,
  showsWindowControls,
} from './chrome-drag'
import { resolveBranchChip } from './chrome-branch'
import { resolveChromeStatus, type ChromeStatus } from './chrome-status'
import { deriveChromeTabs, type ChromeTab } from './chrome-tabs'
import { useGitBranch } from './use-git-branch'
import { useWindowState } from './use-window-state'

/**
 * The frameless window's top bar (v2, V1) — Better-Vibe's own chrome, drawn where the
 * OS title bar used to be, in the Prism token system (`theme/`).
 *
 * Left to right, as in the reference Vibe Desktop screen: the app menu, the sidebar
 * toggle, back/forward, search — then the Thread TAB STRIP (center-left), then the
 * status pill, the git branch chip and the window controls (right).
 *
 * The bar itself is the window's drag handle (`-webkit-app-region: drag`); every
 * interactive cluster opts out with `data-no-drag` + `[-webkit-app-region:no-drag]`, so
 * a click can never be swallowed by a drag and a drag started on the bar can never be
 * interpreted as a click. That attribute is also what {@link isInteractiveChromeTarget}
 * reads to tell a bar double-click from a control double-click.
 *
 * The bar is a PRESENTATIONAL component over data the shell already has: the selected
 * Workspace's unified rows (tab strip), the per-Workspace live flags (status pill), the
 * Workspace directory (branch chip via main). Handlers it is not given render disabled
 * rather than lying about what they do — the mount point decides what the shell can
 * honour today.
 */
export function ChromeBar({
  workspaces,
  nav,
  workspaceFlags,
  rows,
  collapsed,
  onSelectThread,
  onToggleSidebar,
  onNewThread,
  onOpenSearch,
  onOpenSkills,
  onOpenSettings,
  onNavBack,
  onNavForward,
  canGoBack = false,
  canGoForward = false,
}: {
  /** Persisted Workspaces — the selected one supplies the branch chip's directory. */
  workspaces: ListMetadataResult
  /** Which Workspace / Thread is on screen. */
  nav: NavState
  /** Live flags per CONNECTED Workspace (App builds this for warm agents only). */
  workspaceFlags: Readonly<Record<string, WorkspaceFlags>>
  /** The selected Workspace's unified Thread rows (cold + live). */
  rows: readonly UnifiedThreadRow[]
  /** Whether the left sidebar is collapsed — the toggle's state + label. */
  collapsed: boolean
  /** Open a Thread from the strip. */
  onSelectThread: (workspaceId: string, threadId: string) => void
  /** Collapse/expand the sidebar (App's own toggle). Disabled when not provided. */
  onToggleSidebar?: () => void
  onNewThread?: () => void
  onOpenSearch?: () => void
  onOpenSkills?: () => void
  onOpenSettings?: () => void
  /** Thread-history back/forward (App's nav history). Disabled when not provided. */
  onNavBack?: () => void
  onNavForward?: () => void
  canGoBack?: boolean
  canGoForward?: boolean
}): JSX.Element {
  const platform = chromePlatformOf(navigator.userAgent)
  const windowState = useWindowState()
  const selectedWorkspaceId = nav.selectedWorkspaceId
  const workspaceDir =
    workspaces.find((workspace) => workspace.id === selectedWorkspaceId)?.dir ?? null
  const branch = resolveBranchChip(useGitBranch(workspaceDir))
  const status = resolveChromeStatus({ selectedWorkspaceId, workspaceFlags, rows })
  const { tabs, overflow } = deriveChromeTabs({ rows, selectedThreadId: nav.selectedThreadId })

  /**
   * Double-click the (non-interactive) bar background to toggle maximize. Windows does
   * this natively for a drag region (see {@link handlesBarDoubleClick}), so the bar only
   * does it where the OS will not.
   */
  function onDoubleClick(event: MouseEvent<HTMLElement>): void {
    if (!handlesBarDoubleClick(platform)) return
    if (isInteractiveChromeTarget(event.target)) return
    window.api?.windowToggleMaximize()
  }

  return (
    <header
      aria-label="Window chrome"
      onDoubleClick={onDoubleClick}
      // macOS keeps the native traffic lights (main sets `titleBarStyle: 'hiddenInset'`),
      // so the bar pads its left edge to leave them room instead of drawing its own.
      style={platform === 'mac' ? { paddingLeft: 78 } : undefined}
      // Smoked glass: the app canvas' tint, the fixed 172° key-light wash, and the 1px
      // alpha border underneath (Prism `.bv-sheen` + `--bv-border`). The bar is the
      // window's drag handle.
      className={cn(
        'bv-sheen relative z-40 flex h-11 flex-none items-center gap-1 border-b border-border bg-card/70 px-2',
        '[-webkit-app-region:drag]',
      )}
    >
      {/* Left cluster: app menu, sidebar toggle, history, search. */}
      <div data-no-drag className="flex items-center gap-0.5 [-webkit-app-region:no-drag]">
        <AppMenu
          onNewThread={onNewThread}
          onOpenSearch={onOpenSearch}
          onOpenSkills={onOpenSkills}
          onOpenSettings={onOpenSettings}
        />
        <IconButton
          size="icon-sm"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          disabled={!onToggleSidebar}
          onClick={onToggleSidebar}
        >
          <PanelLeft className="size-4" aria-hidden />
        </IconButton>
        <IconButton
          size="icon-sm"
          aria-label="Back"
          title="Back"
          disabled={!onNavBack || !canGoBack}
          onClick={onNavBack}
        >
          <ArrowLeft className="size-4" aria-hidden />
        </IconButton>
        <IconButton
          size="icon-sm"
          aria-label="Forward"
          title="Forward"
          disabled={!onNavForward || !canGoForward}
          onClick={onNavForward}
        >
          <ArrowRight className="size-4" aria-hidden />
        </IconButton>
        <IconButton
          size="icon-sm"
          aria-label="Search"
          title="Search (Ctrl K)"
          disabled={!onOpenSearch}
          onClick={onOpenSearch}
        >
          <Search className="size-4" aria-hidden />
        </IconButton>
      </div>

      {/* Center-left: the open Threads. The strip is bounded (CHROME_MAX_TABS) so the
          bar's right cluster can never be pushed off the window by a long history. */}
      <TabStrip
        tabs={tabs}
        overflow={overflow}
        workspaceId={selectedWorkspaceId}
        onSelectThread={onSelectThread}
      />

      <div className="flex-1 [-webkit-app-region:drag]" />

      {/* Right cluster: what the agents are doing, where the code lives, window verbs. */}
      <div data-no-drag className="flex items-center gap-1.5 [-webkit-app-region:no-drag]">
        <StatusPill status={status} />
        {branch.branch && <BranchChip branch={branch.branch} upstream={branch.upstream} detail={branch.detail} />}
        {showsWindowControls(platform) && <WindowControls state={windowState} />}
      </div>
    </header>
  )
}

/**
 * The hamburger. Not a placeholder menu: it holds the shell's own top-level actions
 * (the ones the sidebar also offers), so it is useful from a collapsed sidebar and
 * becomes the home for app-level items as they land.
 */
function AppMenu({
  onNewThread,
  onOpenSearch,
  onOpenSkills,
  onOpenSettings,
}: {
  onNewThread?: () => void
  onOpenSearch?: () => void
  onOpenSkills?: () => void
  onOpenSettings?: () => void
}): JSX.Element {
  return (
    <Menu>
      <MenuTrigger
        render={
          <IconButton size="icon-sm" aria-label="App menu" title="App menu">
            <MenuIcon className="size-4" aria-hidden />
          </IconButton>
        }
      />
      <MenuContent align="start" className="min-w-[180px]">
        <MenuItem onClick={onNewThread} disabled={!onNewThread}>
          <SquarePen className="size-3.5" aria-hidden />
          New chat
        </MenuItem>
        <MenuItem onClick={onOpenSearch} disabled={!onOpenSearch}>
          <Search className="size-3.5" aria-hidden />
          Search
        </MenuItem>
        <MenuItem onClick={onOpenSkills} disabled={!onOpenSkills}>
          <Sparkles className="size-3.5" aria-hidden />
          Skills
        </MenuItem>
        <MenuSeparator className="my-1 h-px bg-border" />
        <MenuItem onClick={onOpenSettings} disabled={!onOpenSettings}>
          <Settings className="size-3.5" aria-hidden />
          Settings
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}

/**
 * The open-Thread tabs. The ACTIVE tab is the one `.bv-glass` surface on the bar — the
 * Prism glass primitive, so it picks up the palette's tint, 1px alpha border, inner
 * specular highlight and elevation without the bar owning any of that recipe.
 *
 * Semantics: real buttons with `aria-current="page"`, NOT the ARIA tab widget. A
 * `role="tablist"` promises roving tabindex, arrow-key movement and a `tabpanel` that
 * the tabs control — and what these switch is the app's routed conversation outlet,
 * not a panel inside the bar. Plain buttons keep every tab in the natural tab order
 * and still announce as current, which is what the strip actually is: a set of open
 * Threads, one of them current. V6 upgrades this to a real tab widget when
 * side-by-side panes exist and the outlet really becomes a panel.
 */
function TabStrip({
  tabs,
  overflow,
  workspaceId,
  onSelectThread,
}: {
  tabs: ChromeTab[]
  overflow: number
  workspaceId: string | null
  onSelectThread: (workspaceId: string, threadId: string) => void
}): JSX.Element | null {
  if (tabs.length === 0) return null
  return (
    <div
      data-no-drag
      role="group"
      aria-label="Open threads"
      className="flex min-w-0 items-center gap-1 [-webkit-app-region:no-drag]"
    >
      {tabs.map((tab) => (
        <button
          key={tab.threadId}
          type="button"
          aria-current={tab.active ? 'page' : undefined}
          title={tab.title}
          onClick={() => workspaceId && onSelectThread(workspaceId, tab.threadId)}
          className={cn(
            'group flex h-7.5 max-w-[168px] min-w-0 items-center gap-1.5 px-2.5 text-[12px] outline-none',
            'transition-colors duration-[var(--bv-dur-2)] ease-[var(--bv-ease-standard)]',
            'rounded-[var(--bv-v2-r-sm)] focus-visible:ring-2 focus-visible:ring-primary/40',
            tab.active
              ? 'bv-glass text-foreground'
              : 'text-muted-foreground hover:bg-[var(--bv-hover-wash)] hover:text-foreground',
          )}
        >
          <TabDot tab={tab} />
          <span className="truncate">{tab.title}</span>
        </button>
      ))}
      {overflow > 0 && (
        <span
          className="shrink-0 rounded-[var(--bv-v2-r-xs)] px-1.5 py-0.5 text-[10px] font-medium tracking-[var(--bv-track-micro)] text-muted-foreground"
          title={`${overflow} more open thread${overflow === 1 ? '' : 's'} in the sidebar`}
        >
          +{overflow}
        </span>
      )}
    </div>
  )
}

/**
 * The tab's leading mark: attention outranks streaming outranks live. Colour is never
 * the only signal — the mark is paired with the button's `title` and the strip's
 * aria state, and each tone keeps a distinct shape (dot vs ring).
 */
function TabDot({ tab }: { tab: ChromeTab }): JSX.Element | null {
  if (tab.needsAttention) {
    return (
      <span
        aria-hidden
        className="size-1.5 shrink-0 rounded-full bg-[var(--bv-warning)] ring-2 ring-[var(--bv-warning-soft)]"
      />
    )
  }
  if (tab.streaming) {
    return <span aria-hidden className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary" />
  }
  if (tab.live) {
    return <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[var(--bv-success)]" />
  }
  return <ChevronsUpDown aria-hidden className="size-3 shrink-0 opacity-50" />
}

/**
 * The "Local" pill: the connection state, in the reference's shape — a monitor glyph
 * and a micro-capital label, tinted by tone. Tone → tokens only (`--bv-success`,
 * `--bv-warning`, `--bv-muted-foreground`), so it follows all six Prism quadrants.
 */
function StatusPill({ status }: { status: ChromeStatus }): JSX.Element {
  const tones: Record<ChromeStatus['tone'], string> = {
    local: 'text-[var(--bv-success)] border-[color-mix(in_srgb,var(--bv-success)_45%,transparent)] bg-[var(--bv-success-soft)]',
    working:
      'text-primary border-[color-mix(in_srgb,var(--bv-primary)_45%,transparent)] bg-[var(--bv-primary-soft)]',
    attention:
      'text-[var(--bv-warning)] border-[color-mix(in_srgb,var(--bv-warning)_45%,transparent)] bg-[var(--bv-warning-soft)]',
    offline: 'text-muted-foreground border-border bg-transparent',
    empty: 'text-muted-foreground border-transparent bg-transparent',
  }
  return (
    <span
      title={status.detail}
      className={cn(
        'flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-[10px] font-medium',
        'tracking-[var(--bv-track-micro)] uppercase',
        tones[status.tone],
      )}
    >
      <Monitor className="size-3" aria-hidden />
      {status.label}
    </span>
  )
}

/** The git branch chip: `branch → upstream`, the one-line answer to "what will I commit onto". */
function BranchChip({
  branch,
  upstream,
  detail,
}: {
  branch: string
  upstream: string | null
  detail: string
}): JSX.Element {
  return (
    <span
      title={detail}
      className={cn(
        'flex h-6 max-w-[220px] shrink-0 items-center gap-1 rounded-full border border-border px-2',
        'text-[11px] text-muted-foreground',
      )}
    >
      <GitBranch className="size-3 shrink-0" aria-hidden />
      <span className="truncate font-[family-name:var(--bv-v2-font-mono)]" data-chrome-branch>
        {branch}
      </span>
      {upstream && (
        <>
          <span aria-hidden className="shrink-0 opacity-60">
            →
          </span>
          <span className="truncate opacity-80">{upstream}</span>
        </>
      )}
    </span>
  )
}

/**
 * Minimize / maximize-or-restore / close — the OS frame's verbs, over IPC
 * (`main/chrome-window.ts`). Windows proportions: 46px wide, full bar height, hover
 * wash in the theme's tone, and close hovering in the destructive tone (the one warm
 * hover on the bar, so it reads as the dangerous one).
 */
function WindowControls({
  state,
}: {
  state: { maximized: boolean; fullScreen: boolean }
}): JSX.Element {
  return (
    <div className="ml-1 flex items-center self-stretch">
      <WindowControlButton label="Minimize" onClick={() => window.api?.windowMinimize()}>
        <Minus className="size-3.5" aria-hidden />
      </WindowControlButton>
      <WindowControlButton
        label={state.maximized ? 'Restore' : 'Maximize'}
        onClick={() => window.api?.windowToggleMaximize()}
      >
        {state.maximized ? (
          <Copy className="size-3" aria-hidden />
        ) : (
          <Square className="size-3" aria-hidden />
        )}
      </WindowControlButton>
      <WindowControlButton label="Close window" destructive onClick={() => window.api?.windowClose()}>
        <X className="size-3.5" aria-hidden />
      </WindowControlButton>
    </div>
  )
}

function WindowControlButton({
  label,
  destructive = false,
  onClick,
  children,
}: {
  label: string
  destructive?: boolean
  onClick: () => void
  children: JSX.Element
}): JSX.Element {
  const [hover, setHover] = useState(false)
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={cn(
        'flex h-11 w-11 items-center justify-center text-muted-foreground outline-none',
        'transition-colors duration-[var(--bv-dur-1)] ease-[var(--bv-ease-standard)]',
        'focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-inset',
        destructive
          ? hover && 'bg-destructive text-destructive-foreground'
          : hover && 'bg-[var(--bv-hover-wash)] text-foreground',
      )}
    >
      {children}
    </button>
  )
}
