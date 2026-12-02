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
import { Check, ChevronDown, Cpu } from 'lucide-react'
import type { ThreadModels } from '../../../shared/ipc'
import { cn } from '../lib/utils'
import { useGroupEntrance } from '../motion'
import {
  buildPickerModels,
  describeContextWindow,
  orderModels,
  type PickerModel,
} from './catalog-merge'
import { loadModelCatalog, useModelCatalog } from './catalog-store'
import { isNavKey, nextIndex } from './dropdown-nav'

/**
 * The composer toolbar's model control (V2). A faceted dropdown, not a menu of bare
 * ids: the panel opens from the model chip and every row says WHAT the model is.
 *
 * Why a dropdown and not the v1 periodic table: the 2D table was a metaphor for
 * Gemini's element-named families. Vibe's models carry no element names and come from
 * several publishers, so the table was decoration over a six-item list. What is kept
 * from v1 is the model-SOURCE plumbing (`catalog-merge.ts`: the session's
 * `configOptions[id="model"]` list joined onto `$VIBE_HOME`'s catalogue by id-or-alias,
 * plus the context-window caption and its label ruling) — that part was never about
 * the table.
 *
 * Switching reuses the app's one call path: a pick calls `onSelect`, which the composer
 * routes to `setThreadConfig('model', …)` → `session/set_config_option
 * {configId: 'model'}` (`session/set_model` was removed at vibe-acp 2.24.1). The
 * picker never talks to the agent itself, and the chip label is derived from the
 * session's `currentModelId`, so a rejected switch reverts with the rest of the app
 * (ADR-0007).
 *
 * Keyboard: base-ui owns open/close, dismissal and returning focus to the chip; this
 * moves the cursor between rows (`dropdown-nav.ts`), and each row is a real
 * `<button role="option">`, so Enter/Space activation is the platform's, not a
 * re-implementation.
 *
 * The panel is a `.bv-glass` surface and arrives on V3's spring (`bv-panel-enter`, from
 * `motion/motion-tokens.css`); `data-prism-dropdown` stays the handle for anything that
 * needs to address it from an e2e run.
 */
export function ModelDropdown({
  models,
  sessionWindow = null,
  disabled,
  onSelect,
}: {
  models: ThreadModels
  /** The session's effective context window (`usage_update.size`), when it has said. */
  sessionWindow?: number | null
  disabled: boolean
  onSelect: (modelId: string) => void
}): JSX.Element {
  const [open, setOpen] = useState(false)
  const catalog = useModelCatalog()
  const [focused, setFocused] = useState(0)
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])
  // The rows cascade in behind `.bv-panel-enter` (V3, M2): one ref on the list, one
  // attribute on each row, and the motion layer does the rest.
  const listRef = useGroupEntrance(open)

  // Warm the shared catalogue once per app session; the hook above repaints when it
  // lands. Both this dropdown and the vial's fallback read the same store.
  useEffect(() => {
    void loadModelCatalog()
  }, [])

  const rows = useMemo(
    () => orderModels(buildPickerModels(models, catalog, sessionWindow)),
    [models, catalog, sessionWindow],
  )
  const currentLabel = models.availableModels.find((m) => m.modelId === models.currentModelId)?.name

  // Open on the session's own model, wherever the ordering put it.
  useEffect(() => {
    if (!open) return
    const index = rows.findIndex((row) => row.current)
    setFocused(index >= 0 ? index : 0)
  }, [open, rows])

  useEffect(() => {
    if (!open) return
    rowRefs.current[focused]?.focus()
  }, [open, focused])

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (!isNavKey(event.key)) return
      event.preventDefault()
      setFocused((previous) => nextIndex(previous, event.key, rows.length))
    },
    [rows.length],
  )

  const pick = useCallback(
    (modelId: string) => {
      onSelect(modelId)
      setOpen(false)
    },
    [onSelect],
  )

  return (
    <BasePopover.Root open={open} onOpenChange={setOpen}>
      <BasePopover.Trigger
        disabled={disabled}
        aria-label="Model"
        // The current model, so the chip always NAMES what the session is running: unlike
        // Mode and Effort (whose labels still drop out below 600px of composer width — the
        // split-view column, V6), this label stays and truncates instead (#16 item 3: the
        // model is the one value a user cannot infer from a glyph).
        title={currentLabel ? `Model: ${currentLabel}` : 'Model'}
        data-prism-model-chip
        className={cn(
          'inline-flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm text-foreground outline-none transition-colors @max-[480px]:gap-1',
          'hover:text-primary',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-foreground',
          '[&_svg]:pointer-events-none [&_svg]:shrink-0',
        )}
      >
        <Cpu className="size-4 text-muted-foreground" aria-hidden />
        <span className="min-w-0 truncate font-medium">
          {currentLabel ?? models.currentModelId}
        </span>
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
            aria-label="Pick a model"
            data-prism-dropdown
            // Smoked glass from the theme's own primitives (`theme/prism-surfaces.css`):
            // the panel floats over the composer, so it has to read as the same material
            // as the raised surfaces around it rather than as a flat menu. `--raised`
            // supplies the smoked tint + the 172° sheen; the `.bv-rim` below is the
            // 1px key-light seam on the lit edge.
            //
            // The open/close is V3's spring, applied through the motion layer's panel
            // primitive (`motion/motion-tokens.css`) rather than a `transition-*`
            // utility: `.bv-glass` is unlayered and owns `transition` here, so a
            // utility's timing would lose. `bv-panel-enter` also gives base-ui an
            // animation to wait for before it unmounts the popup.
            className="bv-glass bv-glass--raised bv-panel-enter w-[min(92vw,360px)] origin-[bottom_left] overflow-hidden p-0 outline-none"
          >
            {/* The prism facet seam (V3 animates it; here it is the panel's key light). */}
            <div className="bv-rim" aria-hidden />
            <div className="flex items-baseline justify-between gap-2 px-3 pb-1 pt-2">
              <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Model
              </span>
              <span className="truncate text-[10px] text-muted-foreground">
                {/* Say which number the rows show: the session's, or the models' own. */}
                {sessionWindow === null ? 'model maximums' : 'session window'}
              </span>
            </div>
            <div
              ref={listRef}
              role="listbox"
              aria-label="Model"
              onKeyDown={onKeyDown}
              className="max-h-[min(60vh,20rem)] overflow-y-auto p-1"
            >
              {rows.length === 0 ? (
                <p className="px-2 py-3 text-xs text-muted-foreground">
                  No model advertised by this session
                </p>
              ) : (
                rows.map((row, index) => (
                  <ModelRow
                    key={row.id}
                    row={row}
                    tabIndex={index === focused ? 0 : -1}
                    onFocus={() => setFocused(index)}
                    onSelect={() => pick(row.id)}
                    buttonRef={(element) => {
                      rowRefs.current[index] = element
                    }}
                  />
                ))
              )}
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
 * One model, three facets in a row: the display name, the provider family it belongs
 * to with its context window underneath, and a check when it is the session's current
 * model. A model the session advertises twice (catalogue id + `config.toml` alias) gets
 * a hairline `alias` note in its tooltip — the two are separate wire values, so both
 * stay pickable, but the duplicate must not read as a rendering fault.
 */
function ModelRow({
  row,
  tabIndex,
  buttonRef,
  onFocus,
  onSelect,
}: {
  row: PickerModel
  tabIndex: number
  buttonRef: (element: HTMLButtonElement | null) => void
  onFocus: () => void
  onSelect: () => void
}): JSX.Element {
  const windowLabel = describeContextWindow(row.contextWindow, row.windowSource)
  const caption = [row.provider, windowLabel].filter(Boolean).join(' · ')
  return (
    <button
      ref={buttonRef}
      type="button"
      role="option"
      aria-selected={row.current}
      aria-label={[row.name, caption || null, row.aliasOf ? `alias of ${row.aliasOf}` : null]
        .filter(Boolean)
        .join(' · ')}
      title={[
        `${row.name}${row.provider ? ` · ${row.provider}` : ''}`,
        windowLabel ? `${windowLabel} context` : null,
        `id ${row.id}`,
        row.aliasOf ? `same model as ${row.aliasOf}` : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      tabIndex={tabIndex}
      data-motion-row
      onFocus={onFocus}
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left outline-none',
        'transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]',
        'focus-visible:bg-accent focus-visible:ring-1 focus-visible:ring-ring',
        row.current ? 'bg-primary/15' : 'hover:bg-accent',
      )}
    >
      {/* The facet tick: one lit bar marks the active model without a second icon. */}
      <span
        aria-hidden
        className={cn(
          'h-6 w-[2px] shrink-0 rounded-full',
          row.current ? 'bg-primary' : 'bg-border',
        )}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-foreground">{row.name}</span>
        <span className="truncate text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
          {caption || 'no catalogue entry'}
        </span>
      </span>
      <Check
        className={cn('size-3.5 shrink-0 text-primary', row.current ? 'opacity-100' : 'opacity-0')}
        aria-hidden
      />
    </button>
  )
}
