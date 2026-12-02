import { useRef, useState, type JSX, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '../lib/utils'
import {
  DEFAULT_SPLIT_RATIO,
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  splitRatioForDrag,
  splitRatioForKey,
} from './split-ratio-store'

/**
 * The draggable seam between the two conversation columns (V7).
 *
 * Pointer drag: the handle captures the pointer, and each move asks the store's pure
 * `splitRatioForDrag` for the ratio at that offset — the delta is measured against the
 * FLEX ROW's width, captured on pointer-down so a mid-drag layout change cannot make
 * the columns chase the cursor. The parent owns the ratio (it renders the columns), so
 * this component reports `onChange` while dragging and `onCommit` when the gesture
 * settles — one storage write per drag, not one per pixel.
 *
 * Keyboard: the seam is a real WAI-ARIA window splitter — `role="separator"` with
 * `aria-orientation="vertical"`, a value in percent, and a roving focus stop. Left and
 * Right nudge by a step (Shift takes the coarse step), Home/End jump to the bounds and
 * Enter restores the even split, so the layout is fully adjustable without a pointer.
 * Double-click does the same reset for the mouse.
 *
 * It carries no `data-pane-slot`: the columns are what the outlet exposes, and a seam
 * is not a column.
 */
export function SplitDivider({
  ratio,
  onChange,
  onCommit,
  label = 'Resize the columns',
}: {
  /** The left column's share of the width, 0..1 (already clamped by the caller). */
  ratio: number
  /** Live ratio while dragging or arrowing — state only, no storage write. */
  onChange: (ratio: number) => void
  /** The settled ratio, to persist. */
  onCommit: (ratio: number) => void
  label?: string
}): JSX.Element {
  const [dragging, setDragging] = useState(false)
  // The row this seam divides, captured when a drag starts: `parentElement` is the flex
  // row holding the two columns, and its width is what a pixel delta is a share of.
  const origin = useRef<{ x: number; ratio: number; width: number } | null>(null)
  // The newest ratio this handle reported, so a commit never reads a stale prop — the
  // parent's state update is asynchronous, the ref is not.
  const latest = useRef(ratio)

  function report(next: number): void {
    latest.current = next
    onChange(next)
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>): void {
    // Primary button only: a right-click must not start a resize.
    if (event.button !== 0) return
    const width = event.currentTarget.parentElement?.getBoundingClientRect().width ?? 0
    origin.current = { x: event.clientX, ratio, width }
    latest.current = ratio
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>): void {
    const start = origin.current
    if (!start) return
    report(splitRatioForDrag(start.ratio, event.clientX - start.x, start.width))
  }

  function endDrag(event: PointerEvent<HTMLDivElement>): void {
    if (!origin.current) return
    origin.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    onCommit(latest.current)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const next = splitRatioForKey(event.key, ratio, event.shiftKey)
    if (next === null) return
    event.preventDefault()
    report(next)
    onCommit(next)
  }

  function reset(): void {
    report(DEFAULT_SPLIT_RATIO)
    onCommit(DEFAULT_SPLIT_RATIO)
  }

  const percent = Math.round(ratio * 100)
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={Math.round(MIN_SPLIT_RATIO * 100)}
      aria-valuemax={Math.round(MAX_SPLIT_RATIO * 100)}
      aria-valuenow={percent}
      aria-valuetext={`Left column ${percent}%`}
      tabIndex={0}
      title="Drag to resize the columns · arrow keys once focused · double-click to reset"
      data-split-divider
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={reset}
      onKeyDown={onKeyDown}
      className={cn(
        'group relative z-10 flex w-2 shrink-0 cursor-col-resize touch-none items-stretch outline-none select-none',
        'rounded-[var(--bv-v2-r-xs)] focus-visible:ring-2 focus-visible:ring-primary/40',
      )}
    >
      {/* The visible seam: 1px on the Prism border token, so it reads as the same rule
          the columns used to draw themselves — accenting under the pointer or focus so
          it is discoverable as a handle rather than mistaken for a fixed divider. */}
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border',
          'transition-colors duration-[var(--bv-spring-snappy-duration)] ease-[var(--bv-spring-snappy-ease)]',
          'group-hover:bg-primary/40 group-focus-visible:bg-primary/60',
          dragging && 'bg-primary/60',
        )}
      />
    </div>
  )
}
