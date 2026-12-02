import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent,
} from 'react'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { Check, ChevronDown, Sliders } from 'lucide-react'
import type { ThreadReasoningEffort } from '../../../shared/ipc'
import { cn } from '../lib/utils'
import { useGroupEntrance } from '../motion'
import { loadModelCatalog, useModelCatalog } from '../model-picker/catalog-store'
import { isNavKey, nextIndex } from '../model-picker/dropdown-nav'
import {
  buildEffortLevels,
  currentEffortLabel,
  effortCaption,
  modelEffortLevels,
} from './effort-levels'

/**
 * The composer toolbar's thinking-effort control (V5): the Prism effort-slider slot,
 * v2-shaped as a segmented dropdown next to the model chip.
 *
 * It is the same seam V2's model chip uses, one axis over. A pick calls `onSelect`,
 * which the composer routes to `setThreadConfig('reasoningEffort', …)` →
 * `session/set_config_option {configId: 'thinking'}` (that axis has never had a
 * dedicated setter), and the chip label is derived from the session's own
 * `configOptions[id="thinking"].currentValue` — so a rejected change reverts with the
 * rest of the app (ADR-0007) instead of drifting. The control never talks to the
 * agent itself, and a pick made before the first prompt rides the same #75
 * draft-cache path as the model and mode chips (no IPC; applied on the first bind).
 *
 * The LEVELS are the session's, verbatim — labels included. Per-model annotation comes
 * from the catalogue (`modelEffortLevels` → `findEntry(catalog, modelId).reasoning`),
 * read through V2's shared once-per-app-session store, which is also why a level a
 * model was given in `config.toml` mid-session is annotated after the next launch.
 *
 * Keyboard mirrors `ModelDropdown`: base-ui owns open/close, dismissal and returning
 * focus to the chip; `dropdown-nav.ts` owns the cursor; each row is a real
 * `<button role="option">`, so Enter/Space is the platform's activation. The panel is a
 * `.bv-glass` surface and arrives on V3's spring (`bv-panel-enter`, from
 * `motion/motion-tokens.css`), exactly like the model panel's.
 */
export function EffortControl({
  effort,
  modelId,
  disabled,
  onSelect,
}: {
  effort: ThreadReasoningEffort
  /** The session's current model, for the per-model level annotation. */
  modelId: string | null
  disabled: boolean
  onSelect: (value: string) => void
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const catalog = useModelCatalog()
  const [focused, setFocused] = useState(0)
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])
  // The levels cascade in behind `.bv-panel-enter`, same seam as the model panel
  // (V3, M2): one ref on the list, one attribute per row.
  const listRef = useGroupEntrance(open)

  // Warm the shared catalogue (same store as the model chip); the hook repaints when
  // it lands. Reads once per app session by design (see catalog-store.ts).
  useEffect(() => {
    void loadModelCatalog()
  }, [])

  const modelLevels = useMemo(() => modelEffortLevels(catalog, modelId), [catalog, modelId])
  const levels = useMemo(
    () => buildEffortLevels(effort.options, effort.current, modelLevels ?? []),
    [effort, modelLevels],
  )
  const label = currentEffortLabel(effort.options, effort.current)

  // Open on the session's own level, wherever the order put it.
  useEffect(() => {
    if (!open) return
    const index = levels.findIndex((level) => level.current)
    setFocused(index >= 0 ? index : 0)
  }, [open, levels])

  useEffect(() => {
    if (!open) return
    rowRefs.current[focused]?.focus()
  }, [open, focused])

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (!isNavKey(event.key)) return
      event.preventDefault()
      setFocused((previous) => nextIndex(previous, event.key, levels.length))
    },
    [levels.length],
  )

  const pick = useCallback(
    (value: string) => {
      onSelect(value)
      setOpen(false)
    },
    [onSelect],
  )

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen}>
      <BasePopover.Trigger
        disabled={disabled}
        aria-label="Reasoning effort"
        // The current level rides the tooltip too: below 600px of composer width the
        // label hides (a split-view column), and the chip must still name its level.
        title={`Reasoning effort: ${label}`}
        data-prism-effort-chip
        className={cn(
          'inline-flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm text-foreground outline-none transition-colors @max-[480px]:gap-1',
          'hover:text-primary',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-foreground',
          '[&_svg]:pointer-events-none [&_svg]:shrink-0',
        )}
      >
        <Sliders className="size-4 text-muted-foreground" aria-hidden />
        <span className="min-w-0 truncate font-medium @max-[600px]:hidden">{label}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
      </BasePopover.Trigger>
      <BasePopover.Portal>
        <BasePopover.Positioner
          align="start"
          side="top"
          sideOffset={8}
          collisionPadding={12}
          collisionAvoidance={{ side: 'flip', align: 'shift', fallbackAxisSide: 'none' }}
          className="z-50"
        >
          <BasePopover.Popup
            aria-label="Reasoning effort"
            data-prism-effort-panel
            // Same smoked-glass material as the model panel: it floats over the same
            // composer, so it must read as the same surface. Open/close is the motion
            // layer's panel primitive (V3's spring, via `motion/motion-tokens.css`);
            // it grew down-left from the chip, hence the bottom-left origin.
            className="bv-glass bv-glass--raised bv-panel-enter w-[min(92vw,220px)] origin-[bottom_left] overflow-hidden p-0 outline-none"
          >
            {/* The prism facet seam (V3 animates it; here it is the panel's key light). */}
            <div className="bv-rim" aria-hidden />
            <div className="flex items-baseline justify-between gap-2 px-3 pb-1 pt-2">
              <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Effort
              </span>
              <span className="truncate text-[10px] text-muted-foreground">
                {/* Say which list the rows annotate: this model's own levels, or the
                    session's when the catalogue says nothing about the model. */}
                {effortCaption(modelLevels)}
              </span>
            </div>
            <div
              ref={listRef}
              role="listbox"
              aria-label="Reasoning effort"
              onKeyDown={onKeyDown}
              className="max-h-[min(60vh,16rem)] overflow-y-auto p-1"
            >
              {levels.map((level, index) => (
                <EffortRow
                  key={level.value}
                  level={level}
                  count={levels.length}
                  tabIndex={index === focused ? 0 : -1}
                  modelName={modelId}
                  onFocus={() => setFocused(index)}
                  onSelect={() => pick(level.value)}
                  buttonRef={(element) => {
                    rowRefs.current[index] = element
                  }}
                />
              ))}
            </div>
            <p className="border-t border-border/60 px-3 py-1.5 text-[10px] text-muted-foreground">
              ↑↓ move · ↵ select · esc closes
            </p>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}

/**
 * One level: its name, a segmented meter that fills up to its rank (the effort
 * slider's shape, compressed to the levels this session actually offers), and a
 * note when the current model's catalogue entry does not list it.
 */
function EffortRow({
  level,
  count,
  tabIndex,
  modelName,
  buttonRef,
  onFocus,
  onSelect,
}: {
  level: ReturnType<typeof buildEffortLevels>[number]
  count: number
  tabIndex: number
  modelName: string | null
  buttonRef: (element: HTMLButtonElement | null) => void
  onFocus: () => void
  onSelect: () => void
}): JSX.Element {
  const unsupported = level.supported === false
  return (
    <button
      ref={buttonRef}
      type="button"
      role="option"
      aria-selected={level.current}
      aria-label={[
        level.label,
        level.current ? 'current level' : null,
        unsupported ? `not listed for ${modelName}` : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      title={
        unsupported
          ? `${level.label} — this model's catalogue entry does not list it`
          : level.label
      }
      tabIndex={tabIndex}
      data-motion-row
      onFocus={onFocus}
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left outline-none',
        'transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]',
        'focus-visible:bg-accent focus-visible:ring-1 focus-visible:ring-ring',
        level.current ? 'bg-primary/15' : 'hover:bg-accent',
      )}
    >
      {/* The meter: one segment per advertised level, filled to this row's rank. */}
      <span className="flex shrink-0 items-center gap-[2px]" aria-hidden>
        {Array.from({ length: count }, (_, index) => (
          <span
            key={index}
            className={cn(
              'h-2.5 w-[3px] rounded-full',
              index <= level.rank ? 'bg-primary' : 'bg-border',
            )}
          />
        ))}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            'truncate text-sm font-medium',
            unsupported ? 'text-muted-foreground' : 'text-foreground',
          )}
        >
          {level.label}
        </span>
        {unsupported && (
          <span className="truncate text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            not offered
          </span>
        )}
      </span>
      <Check
        className={cn('size-3.5 shrink-0 text-primary', level.current ? 'opacity-100' : 'opacity-0')}
        aria-hidden
      />
    </button>
  )
}
