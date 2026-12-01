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
import { buildPickerModels, describeContextWindow, formatContextWindow } from './catalog-merge'
import { loadModelCatalog, useModelCatalog } from './catalog-store'
import { placeModels, sortTiles, type PickerTile } from './placement'
import { PERIODIC_ROWS, PERIODIC_SLOTS } from './periodic-table'
import { isNavKey, nextTileIndex } from './tile-nav'

/**
 * The composer header's model control (T3): Obsidian Prism's 2D periodic-table model
 * picker, bound to the models the live session actually advertises.
 *
 * Ported from obsidian-prism's `vendor/periodic-picker/periodic-2d-{picker,view,style}.js`
 * with all Antigravity coupling stripped: no `data-testid` selectors, no React-fiber
 * walk, no synthetic `PointerEvent` dispatch, no `__ag*` globals. What is kept is the
 * layout (18 × 7 compact table, faint cells, a centre "well" carrying the detail) and
 * the categorisation idea (see `families.ts` / `placement.ts`). What replaced the
 * host bridge is the app's own seam: `models` comes from the session's
 * `configOptions[id="model"]`, and a pick calls `onSelect` — which the composer routes
 * to `setThreadConfig('model', …)` → `session/set_config_option {configId:'model'}`
 * (`session/set_model` was removed at vibe-acp 2.24.1). The picker never talks to the
 * agent itself.
 *
 * Tile captions (context windows) come from the on-disk catalogue over IPC
 * (`modelCatalog:list`), loaded once per app session and shared: a session keeps its
 * own list, so a failed read just means no captions, never an empty grid. The caption
 * is the window the SESSION counts against (`usage_update.size`, passed in as
 * `sessionWindow`) capped by the model's own maximum — one story with the vial and the
 * usage bar, which gauge the same number.
 */

/**
 * The trigger chip + the grid. Rendered from the composer's control row in place of a
 * plain model menu; `disabled` is the between-turns gate the other chips use.
 */
export function ModelSelector({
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
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)
  const tileRefs = useRef<(HTMLButtonElement | null)[]>([])

  // Warm the shared catalogue once per app session; the hook above repaints when it
  // lands. Both the picker and the vial's fallback read the same store.
  useEffect(() => {
    void loadModelCatalog()
  }, [])

  const pickerModels = useMemo(
    () => buildPickerModels(models, catalog, sessionWindow),
    [models, catalog, sessionWindow],
  )
  const tiles = useMemo(() => sortTiles(placeModels(pickerModels)), [pickerModels])
  const placed = useMemo(() => new Set(tiles.map((tile) => tile.model.id)), [tiles])
  const unplaced = pickerModels.filter((model) => !placed.has(model.id))
  const currentTile = tiles.find((tile) => tile.model.current) ?? null
  const currentLabel = models.availableModels.find((m) => m.modelId === models.currentModelId)?.name

  // Open on the session's own model, wherever the grid put it.
  useEffect(() => {
    if (!open) return
    const index = tiles.findIndex((tile) => tile.model.current)
    setFocused(index >= 0 ? index : 0)
    setPreviewIndex(null)
  }, [open, tiles])

  const byCell = useMemo(() => {
    const map = new Map<string, { tile: PickerTile; index: number }>()
    tiles.forEach((tile, index) => map.set(`${tile.row}:${tile.column}`, { tile, index }))
    return map
  }, [tiles])

  const preview = tiles[previewIndex ?? focused] ?? currentTile ?? tiles[0] ?? null

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (!isNavKey(event.key)) return
      event.preventDefault()
      const next = nextTileIndex(tiles, focused, event.key)
      setFocused(next)
      tileRefs.current[next]?.focus()
    },
    [focused, tiles],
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
        title="Model"
        className={cn(
          'inline-flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm text-foreground outline-none transition-colors @max-[480px]:gap-1',
          'hover:text-primary',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-foreground',
          '[&_svg]:pointer-events-none [&_svg]:shrink-0',
        )}
      >
        <Cpu className="size-4 text-muted-foreground" aria-hidden />
        <span className="min-w-0 truncate font-medium @max-[480px]:hidden">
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
            // Smoked glass, from the theme's own primitive (`theme/prism-surfaces.css`):
            // the grid floats over the composer, so it has to read as the same material
            // as the raised surfaces around it rather than as a flat panel.
            className="bv-glass bv-glass--raised w-[min(94vw,780px)] p-2 outline-none"
          >
            <div
              role="radiogroup"
              aria-label="Model"
              onKeyDown={onKeyDown}
              onMouseLeave={() => setPreviewIndex(null)}
              className="grid gap-[3px]"
              style={{
                gridTemplateColumns: 'repeat(18, minmax(0, 1fr))',
                gridTemplateRows: `repeat(${PERIODIC_ROWS}, minmax(23px, 1fr))`,
              }}
            >
              {PERIODIC_SLOTS.map((slot) => {
                const cell = byCell.get(`${slot.row}:${slot.column}`)
                return (
                  <div
                    key={`${slot.row}:${slot.column}`}
                    style={{ gridRow: slot.row, gridColumn: slot.column }}
                    aria-hidden={cell ? undefined : true}
                    className="flex min-w-0"
                  >
                    {cell ? (
                      <ModelTile
                        tile={cell.tile}
                        caption={formatContextWindow(cell.tile.model.contextWindow)}
                        tabIndex={cell.index === focused ? 0 : -1}
                        onFocus={() => setFocused(cell.index)}
                        onPreview={() => setPreviewIndex(cell.index)}
                        onSelect={() => pick(cell.tile.model.id)}
                        buttonRef={(element) => {
                          tileRefs.current[cell.index] = element
                        }}
                      />
                    ) : (
                      // The donor's "blind" cell: the table reads as a table even
                      // where no model sits.
                      <div className="min-w-0 flex-1 rounded-[3px] border border-border/45" />
                    )}
                  </div>
                )
              })}
              {/* The well: the donor puts title + detail in the table's empty middle
                  (columns 3–12, periods 1–4), which leaves the tiles to be symbols. */}
              <div
                style={{ gridColumn: '3 / 13', gridRow: '1 / 5' }}
                className="flex min-w-0 flex-col items-center justify-center gap-0.5 px-4 text-center"
              >
                <p className="text-[9px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                  Model
                </p>
                <p className="max-w-full truncate text-sm font-semibold text-foreground">
                  {preview?.model.name ?? currentLabel ?? '—'}
                </p>
                <p className="max-w-full truncate text-[11px] text-muted-foreground">
                  {preview
                    ? [
                        preview.model.family.label,
                        describeContextWindow(preview.model.contextWindow, preview.model.windowSource),
                        preview.model.current ? 'active' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : 'No model advertised by this session'}
                </p>
                <p className="max-w-full truncate text-[10px] text-muted-foreground/80">
                  {/* The duplicate the session advertises twice (catalogue id + the
                      config.toml alias): both stay pickable, but say which is which. */}
                  {preview?.model.aliasOf
                    ? `${preview.model.id} — alias of ${preview.model.aliasOf}`
                    : (preview?.model.family.blurb ?? '')}
                </p>
                {/* Phase 2: the effort/thinking slider mounts here (one slot, one
                    child — it must not reshape the table). */}
                <div
                  data-prism-effort-slot
                  aria-hidden
                  className="mt-1 h-4 w-24 rounded border border-dashed border-border/70"
                />
              </div>
            </div>
            {unplaced.length > 0 && (
              // Defensive only: the table seats 36 models, a session advertises ~6.
              // A model past that still has to be pickable, so it falls back to a chip.
              <div className="mt-1 flex flex-wrap gap-1 px-1">
                {unplaced.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => pick(model.id)}
                    className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[11px] hover:bg-accent"
                  >
                    {model.current && <Check className="size-3" aria-hidden />}
                    {model.name}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-1 px-1 text-[10px] text-muted-foreground">
              Arrows move · Enter picks · Esc closes
              {/* Only say it when it is true: before the session reports its window
                  the captions ARE the provider maxima, and the vial says so too. */}
              {sessionWindow === null && ' · captions are model maximums'}
            </p>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}

/**
 * One lit cell: the element symbol, the model's context window under it (the donor's
 * mass line), and a hairline selected state. Native `<button>` + `role="radio"`, so
 * keyboard and screen readers get the behaviour from the platform rather than from a
 * re-implementation.
 *
 * A tile that is a secondary name for a model the session also advertises under its
 * canonical id gets a corner dot: the grid shows both (they are separate wire values),
 * and the dot is what stops the duplicate reading as a rendering fault.
 */
function ModelTile({
  tile,
  caption,
  tabIndex,
  buttonRef,
  onFocus,
  onPreview,
  onSelect,
}: {
  tile: PickerTile
  caption: string | null
  tabIndex: number
  buttonRef: (element: HTMLButtonElement | null) => void
  onFocus: () => void
  onPreview: () => void
  onSelect: () => void
}): JSX.Element {
  const windowLabel = describeContextWindow(tile.model.contextWindow, tile.model.windowSource)
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={tile.model.current}
      aria-label={`${tile.model.name} (${tile.model.family.label})${tile.model.aliasOf ? `, alias of ${tile.model.aliasOf}` : ''}`}
      title={[
        `${tile.model.name} · ${tile.model.family.label}`,
        windowLabel ? `${windowLabel} context` : null,
        `id ${tile.model.id}`,
        tile.model.aliasOf ? `same model as ${tile.model.aliasOf}` : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      tabIndex={tabIndex}
      onFocus={onFocus}
      onMouseEnter={onPreview}
      onClick={onSelect}
      className={cn(
        'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-px rounded-[3px] border px-0.5 leading-none outline-none',
        'transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]',
        'focus-visible:ring-1 focus-visible:ring-ring',
        'motion-safe:hover:-translate-y-px',
        tile.model.current
          ? 'border-primary bg-primary/15 text-foreground'
          : 'border-border bg-card text-foreground hover:bg-accent',
      )}
    >
      <span className="text-[11px] font-semibold">{tile.symbol}</span>
      {caption && <span className="text-[8px] text-muted-foreground">{caption}</span>}
      {tile.model.aliasOf && (
        <span
          aria-hidden
          className="absolute right-[2px] top-[2px] size-[3px] rounded-full bg-muted-foreground/70"
        />
      )}
    </button>
  )
}
