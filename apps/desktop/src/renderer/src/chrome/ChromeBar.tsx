import {
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronsUpDown,
  Columns2,
  Copy,
  GitBranch,
  Menu as MenuIcon,
  Minus,
  Monitor,
  PanelLeft,
  Plus,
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
import {
  deriveChromeTabs,
  opensInOtherPane,
  panePanelId,
  paneTabId,
  rovingTabTarget,
  type ChromeTab,
} from './chrome-tabs'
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
  panes = [],
  collapsed,
  sidebarExpands = null,
  onSelectThread,
  onToggleSidebar,
  onNewThread,
  onToggleSplit,
  onOpenInOtherPane,
  onOpenSearch,
  onOpenSkills,
  onOpenSettings,
  onNavBack,
  onNavForward,
  canGoBack = false,
  canGoForward = false,
  rightActions = null,
  sidebarHoverProps = null,
}: {
  /** Persisted Workspaces — the selected one supplies the branch chip's directory. */
  workspaces: ListMetadataResult
  /** Which Workspace / Thread is on screen. */
  nav: NavState
  /** Live flags per CONNECTED Workspace (App builds this for warm agents only). */
  workspaceFlags: Readonly<Record<string, WorkspaceFlags>>
  /** The selected Workspace's unified Thread rows (cold + live). */
  rows: readonly UnifiedThreadRow[]
  /**
   * The selected Workspace's on-screen pane slots, left to right (`panesOf`). Two
   * entries mean SPLIT VIEW: the strip marks both columns and its split toggle
   * reads as pressed. Empty for a Workspace with no live session.
   */
  panes?: readonly string[]
  /** Whether the left sidebar is collapsed — the toggle's state + label. */
  collapsed: boolean
  /**
   * Whether the toggle will EXPAND the sidebar, when the shell resolved that for
   * itself (`shell/sidebar-responsive.ts` → `sidebarToggleExpands`). A narrow window
   * with the peek overlay open is `collapsed` yet the toggle CLOSES it, so the label
   * cannot be derived from `collapsed` alone. Falls back to `!collapsed`.
   */
  sidebarExpands?: boolean | null
  /** Open a Thread from the strip: focuses its column, or loads the focused one. */
  onSelectThread: (workspaceId: string, threadId: string) => void
  /** Collapse/expand the sidebar (App's own toggle). Disabled when not provided. */
  onToggleSidebar?: () => void
  /** Start a new session — the strip's + (it lands in the FOCUSED pane). */
  onNewThread?: () => void
  /**
   * Split / merge the conversation columns (V6). Split adds the second column (an
   * already-open session, or a new one when this Workspace has only one) and merge
   * collapses onto the focused pane. Disabled when not provided.
   */
  onToggleSplit?: () => void
  /**
   * Show a Thread in the OTHER column (V7): the alt/middle-click gesture on a tab.
   * Splits when there is only one column, and never puts a Thread on screen twice.
   * Disabled (falls back to a plain tab click) when not provided.
   */
  onOpenInOtherPane?: (workspaceId: string, threadId: string) => void
  onOpenSearch?: () => void
  onOpenSkills?: () => void
  onOpenSettings?: () => void
  /** Thread-history back/forward (App's nav history). Disabled when not provided. */
  onNavBack?: () => void
  onNavForward?: () => void
  canGoBack?: boolean
  canGoForward?: boolean
  /**
   * App-owned layout controls for the right cluster (open-in-editor, side panel,
   * terminal). They are the shell's own verbs rather than the bar's, so the bar
   * renders whatever it is handed and draws nothing when it is handed nothing.
   */
  rightActions?: ReactNode
  /**
   * Hover-to-peek intent for the collapsed sidebar (`shell/sidebar-peek.ts`). The
   * toggle moved here from the retired #113 header, and the peek follows the toggle,
   * so the shared controller's handlers arrive through this seam.
   */
  sidebarHoverProps?: { onMouseEnter: () => void; onMouseLeave: () => void } | null
}): JSX.Element {
  const platform = chromePlatformOf(navigator.userAgent)
  const windowState = useWindowState()
  const selectedWorkspaceId = nav.selectedWorkspaceId
  const workspaceDir =
    workspaces.find((workspace) => workspace.id === selectedWorkspaceId)?.dir ?? null
  const branch = resolveBranchChip(useGitBranch(workspaceDir))
  const status = resolveChromeStatus({ selectedWorkspaceId, workspaceFlags, rows })
  const { tabs, overflow } = deriveChromeTabs({
    rows,
    selectedThreadId: nav.selectedThreadId,
    panes,
  })
  const splitOpen = panes.length > 1
  const expandsSidebar = sidebarExpands ?? !collapsed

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
      // Liquid glass: the glisse material (`lg-glass` — bridge tint, frost, lit
      // edge) under the fixed 172° Prism key-light wash (`.bv-sheen`'s background-
      // image composes on top of the glass tint), and the 1px alpha border under
      // it. The bar is the window's drag handle.
      className={cn(
        'lg-glass bv-sheen relative z-40 flex h-11 flex-none items-center gap-1 border-b border-border px-2',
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
        <span
          className="flex items-center"
          onMouseEnter={sidebarHoverProps?.onMouseEnter}
          onMouseLeave={sidebarHoverProps?.onMouseLeave}
        >
          <IconButton
            size="icon-sm"
            aria-label={expandsSidebar ? 'Expand sidebar' : 'Collapse sidebar'}
            title={expandsSidebar ? 'Expand sidebar' : 'Collapse sidebar'}
            disabled={!onToggleSidebar}
            onClick={onToggleSidebar}
          >
            <PanelLeft className="size-4" aria-hidden />
          </IconButton>
        </span>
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

      {/* Center-left: the open Threads, one tab per session and one column per pane.
          The strip is bounded (CHROME_MAX_TABS) so the bar's right cluster can never
          be pushed off the window by a long history. It also owns the session verbs:
          + starts one in the focused pane, the split toggle adds/removes the second
          column. */}
      <TabStrip
        tabs={tabs}
        overflow={overflow}
        workspaceId={selectedWorkspaceId}
        onSelectThread={onSelectThread}
        onNewThread={onNewThread}
        onToggleSplit={onToggleSplit}
        onOpenInOtherPane={onOpenInOtherPane}
        splitOpen={splitOpen}
      />

      <div className="flex-1 [-webkit-app-region:drag]" />

      {/* Right cluster: what the agents are doing, where the code lives, window verbs. */}
      <div data-no-drag className="flex items-center gap-1.5 [-webkit-app-region:no-drag]">
        {rightActions}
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
 * Semantics (V6 promotion of V1's `aria-current` buttons): a real ARIA TAB WIDGET.
 * Once side-by-side panes exist the outlet really is a set of panels — each pane is a
 * `role="tabpanel"` — so the strip honours what `role="tablist"` promises: roving
 * tabindex (only the selected tab is in the tab order), ArrowLeft/ArrowRight/Home/End
 * moving selection with AUTOMATIC activation (the way the strip behaves with a mouse),
 * and `aria-controls` on every tab that owns a panel. A tab whose Thread is open but
 * not on screen (a third session, tab-only) is still a tab — clicking it loads it into
 * the focused column — and it carries no `aria-controls`, because no panel of that id
 * exists until it lands in a column.
 *
 * The two session verbs live here rather than in the App menu because they act on the
 * STRIP: `+` starts a session in the focused pane, and the split toggle adds or removes
 * the second column. The strip also carries the split view's own gesture (V7): an
 * alt-click (or middle-click) on a tab asks for that Thread in the OTHER column — the
 * split toggle is the same idea without naming a Thread.
 */
function TabStrip({
  tabs,
  overflow,
  workspaceId,
  onSelectThread,
  onNewThread,
  onToggleSplit,
  onOpenInOtherPane,
  splitOpen,
}: {
  tabs: ChromeTab[]
  overflow: number
  workspaceId: string | null
  onSelectThread: (workspaceId: string, threadId: string) => void
  onNewThread?: () => void
  onToggleSplit?: () => void
  onOpenInOtherPane?: (workspaceId: string, threadId: string) => void
  splitOpen: boolean
}): JSX.Element | null {
  // Roving tabindex: the DOM node of each tab, so an arrow key can move REAL focus to
  // the tab it just selected (the panel follows through the ordinary selection path).
  const nodes = useRef(new Map<string, HTMLButtonElement>())
  if (tabs.length === 0 && !onNewThread) return null
  const rovingIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.active),
  )

  function select(threadId: string): void {
    if (workspaceId) onSelectThread(workspaceId, threadId)
  }

  /**
   * One tab activation. A plain click (or Enter/Space) selects; the SPLIT-view gesture
   * (alt+click, middle-click) asks App for the OTHER column instead, falling back to a
   * plain select when the shell did not hand that verb over. The ARIA tabs model is
   * untouched either way: the same tab stays `role="tab"` with its roving tabindex,
   * and the panel that follows is still the one this tab controls.
   */
  function activate(event: MouseEvent<HTMLButtonElement>, threadId: string): void {
    if (workspaceId && onOpenInOtherPane && opensInOtherPane(event)) {
      onOpenInOtherPane(workspaceId, threadId)
      return
    }
    select(threadId)
  }

  function onTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, threadId: string): void {
    const current = tabs.findIndex((tab) => tab.threadId === threadId)
    const target = rovingTabTarget(event.key, current, tabs.length)
    if (target === null) return
    event.preventDefault()
    const next = tabs[target]
    if (!next) return
    select(next.threadId)
    nodes.current.get(next.threadId)?.focus()
  }

  return (
    <div
      data-no-drag
      className="flex min-w-0 items-center gap-1 [-webkit-app-region:no-drag]"
    >
      <div role="tablist" aria-label="Open threads" className="flex min-w-0 items-center gap-1">
        {tabs.map((tab, index) => (
          <button
            key={tab.threadId}
            type="button"
            role="tab"
            id={paneTabId(tab.threadId)}
            aria-selected={tab.active}
            aria-controls={tab.pane === null ? undefined : panePanelId(tab.threadId)}
            tabIndex={index === rovingIndex ? 0 : -1}
            ref={(node) => {
              if (node) nodes.current.set(tab.threadId, node)
              else nodes.current.delete(tab.threadId)
            }}
            title={
              (tab.pane === null
                ? `${tab.title} — opens in the focused column`
                : `${tab.title} — column ${tab.pane + 1}`) +
              // Advertise the gesture only where the shell can honour it.
              (onOpenInOtherPane ? ' · Alt-click: the other column' : '')
            }
            onClick={(event) => activate(event, tab.threadId)}
            onAuxClick={(event) => {
              // Middle-click never fires a `click`; without this it would do nothing.
              if (event.button !== 1) return
              event.preventDefault()
              activate(event, tab.threadId)
            }}
            onKeyDown={(event) => onTabKeyDown(event, tab.threadId)}
            className={cn(
              'group flex h-7.5 max-w-[168px] min-w-0 items-center gap-1.5 px-2.5 text-[12px] outline-none',
              // Tab state on the motion tokens (V7): `snappy` is the donor's segmented
              // control spring. The ACTIVE tab is a `.bv-glass` surface, whose own
              // unlayered recipe keeps its colour transition; this pair is what the
              // inactive and hover states — and the strip's whole feel — run on.
              'transition-colors duration-[var(--bv-spring-snappy-duration)] ease-[var(--bv-spring-snappy-ease)]',
              'rounded-[var(--bv-v2-r-sm)] focus-visible:ring-2 focus-visible:ring-primary/40',
              tab.active
                ? 'bv-glass text-foreground'
                : 'text-muted-foreground hover:bg-[var(--bv-hover-wash)] hover:text-foreground',
            )}
          >
            <TabDot tab={tab} />
            <span className="truncate">{tab.title}</span>
            {tab.pane !== null && splitOpen && <PaneOrdinal slot={tab.pane} />}
          </button>
        ))}
      </div>
      {overflow > 0 && (
        <span
          className="shrink-0 rounded-[var(--bv-v2-r-xs)] px-1.5 py-0.5 text-[10px] font-medium tracking-[var(--bv-track-micro)] text-muted-foreground"
          title={`${overflow} more open thread${overflow === 1 ? '' : 's'} in the sidebar`}
        >
          +{overflow}
        </span>
      )}
      <IconButton
        size="icon-sm"
        aria-label="New session"
        title="New session — opens in the focused column"
        disabled={!onNewThread}
        onClick={onNewThread}
      >
        <Plus className="size-4" aria-hidden />
      </IconButton>
      <IconButton
        size="icon-sm"
        aria-label={splitOpen ? 'Merge panes' : 'Split view'}
        title={
          splitOpen
            ? 'Merge the columns into one'
            : 'Split view — a second session beside this one'
        }
        aria-pressed={splitOpen}
        className={splitOpen ? 'bg-primary/15 text-primary' : undefined}
        disabled={!onToggleSplit || !workspaceId}
        onClick={onToggleSplit}
      >
        <Columns2 className="size-4" aria-hidden />
      </IconButton>
    </div>
  )
}

/**
 * Which column a split tab fills, as a micro numeral — the only cue that two of the
 * tabs are the two halves of the screen. Colour is never the sole signal, and the
 * numeral is redundant with the tab's `title` and the panels' own landmarks.
 */
function PaneOrdinal({ slot }: { slot: number }): JSX.Element {
  return (
    <span
      aria-hidden
      className="shrink-0 rounded-[var(--bv-v2-r-xs)] border border-border px-1 text-[9px] leading-3.5 text-muted-foreground"
    >
      {slot + 1}
    </span>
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
        // Window verbs on the motion tokens (V7): `micro` — the donor's small, quick
        // spring for glyphs and their buttons.
        'transition-colors duration-[var(--bv-spring-micro-duration)] ease-[var(--bv-spring-micro-ease)]',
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
