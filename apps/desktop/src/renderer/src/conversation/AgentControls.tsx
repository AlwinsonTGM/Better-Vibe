import { type JSX } from 'react'
import { Check, ChevronDown, Shield, type LucideIcon } from 'lucide-react'
import type {
  ThreadConfigAxis,
  ThreadModes,
  ThreadModels,
  ThreadReasoningEffort,
} from '../../../shared/ipc'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../ui/menu'
import { cn } from '../lib/utils'
import { ModelDropdown } from '../model-picker/ModelDropdown'
import { EffortControl } from '../effort/EffortControl'
import { modesWithoutBotProfiles } from './ordinary-modes'

/**
 * The composer's agent-controls (#66): Mode / Model / Reasoning-effort pickers,
 * each showing the Thread's current value and a picker of its options — a base-ui
 * menu for Mode, and (V2/V5) a faceted dropdown for Model and Effort. Vibe-owned,
 * display-from-session-state (ADR-0007): the current values come from the
 * connection (sourced from `session/new`), and a pick fires `onSetConfig` which App
 * reflects OPTIMISTICALLY and reverts on failure — a change emits no notification.
 *
 * Restyled to the design system (#117): borderless `icon + label + chevron` chips
 * that live inline in the composer card's control row (per the prototype), not a
 * bordered pill row. `disabled` is the between-turns gate — true only WHILE a turn
 * streams (a pre-prompt draft is NOT processing, so its pickers are live: #75 lets the
 * user pre-select before a session exists, and App caches the pick to apply on the
 * first bind). The row renders nothing when the agent advertises no axes at all.
 *
 * One deliberate subtraction from session state: Mistro Bot personas are filtered
 * out of the Mode list (`modesWithoutBotProfiles`, ADR-0007's recorded amendment).
 */
export function AgentControls({
  modes: sessionModes,
  models,
  sessionWindow = null,
  reasoningEffort,
  disabled,
  onSetConfig,
}: {
  modes: ThreadModes | null
  models: ThreadModels | null
  /** The session's effective context window (`usage_update.size`), for tile captions. */
  sessionWindow?: number | null
  reasoningEffort: ThreadReasoningEffort | null
  disabled: boolean
  onSetConfig: (axis: ThreadConfigAxis, value: string) => void
}): JSX.Element | null {
  // Mistro Bot personas are agent profiles, and Vibe publishes every profile as a
  // selectable mode — so an ordinary Thread's approval-posture list would fill up
  // with the user's teammates (#448). Filtered HERE, at the one component that
  // renders a Mode picker, so no caller can route around it.
  const modes = modesWithoutBotProfiles(sessionModes)
  if (!modes && !models && !reasoningEffort) return null
  return (
    // min-w-0 + no wrap: in a narrow composer the chips SHRINK (labels truncate, see
    // AgentControl) instead of wrapping into a stack that overflows the control row.
    <div className="flex min-w-0 items-center gap-1">
      {modes && (
        <AgentControl
          label="Mode"
          icon={Shield}
          current={modes.currentModeId}
          options={modes.availableModes.map((m) => ({ value: m.id, label: m.name }))}
          disabled={disabled}
          onSelect={(value) => onSetConfig('mode', value)}
        />
      )}
      {models && (
        // The Model axis is the faceted dropdown (V2) instead of a plain menu: same
        // seam — `onSetConfig('model', …)` → `session/set_config_option` with
        // `configId: "model"` — so switching stays one code path.
        <ModelDropdown
          models={models}
          sessionWindow={sessionWindow}
          disabled={disabled}
          onSelect={(value) => onSetConfig('model', value)}
        />
      )}
      {reasoningEffort && (
        // The Effort axis is the faceted dropdown from V5, in the slot V2 left next to
        // the model chip: same seam as before — `onSetConfig('reasoningEffort', …)` →
        // `session/set_config_option` with `configId: "thinking"` — now with the
        // session's own level names and the current model's levels annotated from the
        // catalogue (`findEntry(catalog, modelId).reasoning`).
        <EffortControl
          effort={reasoningEffort}
          modelId={models?.currentModelId ?? null}
          disabled={disabled}
          onSelect={(value) => onSetConfig('reasoningEffort', value)}
        />
      )}
    </div>
  )
}

interface ControlOption {
  value: string
  label: string
}

/**
 * One borderless picker chip. base-ui owns focus / keyboard nav / dismissal; this
 * layers on the brand chip look (muted `icon + label + chevron`, accent-text hover)
 * and a leading check on the active option. `disabled` greys the trigger and stops
 * it opening.
 */
function AgentControl({
  label,
  icon: Icon,
  current,
  options,
  disabled,
  onSelect,
}: {
  label: string
  icon?: LucideIcon
  current: string | null
  options: ControlOption[]
  disabled: boolean
  onSelect: (value: string) => void
}): JSX.Element {
  const currentLabel = options.find((o) => o.value === current)?.label ?? current ?? '—'
  return (
    <Menu>
      <MenuTrigger
        disabled={disabled}
        aria-label={label}
        // The current value rides the tooltip too: below 600px of composer width the
        // label hides (a split-view column), and the chip must still name its mode.
        title={`${label}: ${currentLabel}`}
        className={cn(
          'inline-flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm text-foreground outline-none transition-colors @max-[480px]:gap-1',
          'hover:text-primary',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-foreground',
          '[&_svg]:pointer-events-none [&_svg]:shrink-0',
        )}
      >
        {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden />}
        {/* truncate (not wrap): a long model id like "devstral-small" must never
            line-break inside the chip; in a tight column it ellipsizes instead. Below
            600px of composer width the label HIDES entirely — an empty truncated span
            would still cost two flex gaps between icon and chevron — leaving a clean
            icon+chevron chip (the trigger's title/aria-label still name it). 600 (not
            the old 480) is the SPLIT-VIEW column width (V6): two panes at 1400px give
            each composer ~520px, where every label would truncate mid-word instead of
            fitting. */}
        <span className="min-w-0 truncate font-medium @max-[600px]:hidden">{currentLabel}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
      </MenuTrigger>
      <MenuContent align="start">
        {options.map((o) => (
          <MenuItem key={o.value} onClick={() => onSelect(o.value)}>
            <Check
              className={cn('size-3.5', o.value === current ? 'opacity-100' : 'opacity-0')}
              aria-hidden
            />
            {o.label}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}
