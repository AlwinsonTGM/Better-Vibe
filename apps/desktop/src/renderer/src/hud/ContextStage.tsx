import { createPortal } from 'react-dom'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { ChevronsDown, ChevronsUp, Pin } from 'lucide-react'
import { cn } from '../lib/utils'
import { IconButton } from '../ui/icon-button'
import { Vial } from '../vial/Vial'
import { VialCompact } from '../vial/VialCompact'
import { CompanionStrip } from '../companions/CompanionStrip'
import type { ContextUsage } from '../conversation/reducer'
import {
  STAGE_EDGE_MARGIN,
  clampStagePlacement,
  setStageState,
  useStageState,
  type StagePlacement,
  type StageSlot,
  type StageState,
} from './stage-store'

/**
 * The context stage (V5, prism-v2): the vial and the pixel companion as ONE draggable,
 * toggleable unit above the Composer.
 *
 * `hud/**` owns what the two T2/V4 zones never wanted to own — the placement and the
 * collapse. Docked (the default) the stage renders EXACTLY the layout the vial and the
 * companion have always had: the vial row, then the pet, in the composer's measure. A
 * drag undocks it into a fixed glass panel anywhere in the window; the placement
 * persists per pane slot (`stage-store.ts` — split view and the side panel each get
 * their own). The toggle on the stage itself collapses the big tube to the compact
 * one-line reading (`vial/VialCompact.tsx`), and the pin returns a floating stage home.
 *
 * Direct manipulation is direct: `pointermove` writes `left/top` straight to the element
 * (no React state, no re-render per frame — the vial's canvas and the pet's tick never
 * even notice the drag), and the store is only touched on release, once, with the
 * clamped result. Keyboard users get the same freedom: with the floating stage focused,
 * arrows nudge (Shift = larger steps) and Escape docks.
 *
 * The stage is decorative chrome around live readings the transcript already announces,
 * so the drag affordance is not itself in the tab order beyond the two real buttons —
 * but a floating stage is focusable (`tabIndex={0}`) because it can be moved by key.
 */

/** Live label for the stage's group role. */
const STAGE_ARIA_LABEL = 'Context vial and companion'

/** The collapse toggle's accessible names. */
const STAGE_COLLAPSE_LABEL = 'Collapse the context vial to one line'
const STAGE_EXPAND_LABEL = 'Expand the context vial'

/** The pin's accessible name, floating only: back to the docked spot above the composer. */
const STAGE_DOCK_LABEL = 'Return the context vial above the composer'

/** Keyboard nudge step in px — Shift multiplies by 4. */
const STAGE_NUDGE_PX = 8

/** What a pointerdown captured for the drag: the element's origin and the grab offset. */
interface DragState {
  pointerId: number
  originX: number
  originY: number
  grabX: number
  grabY: number
  moved: boolean
}

export function ContextStage({
  slot,
  usage,
  streaming,
  fallbackContextWindow = null,
  awaitingApproval,
}: {
  /** Which conversation column this stage belongs to — the persisted placement is per slot. */
  slot: StageSlot
  usage: ContextUsage | null
  /** A turn is in flight — passed straight through to the vial and the pet. */
  streaming: boolean
  /** The active model's configured `max_context_length`: the vial's fallback denominator. */
  fallbackContextWindow?: number | null
  /** A permission item is still unanswered — the pet's alert pose. */
  awaitingApproval: boolean
}): JSX.Element {
  const stage = useStageState(slot)
  const storage = window.localStorage
  const rootRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const [dragging, setDragging] = useState(false)
  /** The floating panel's measured box, kept for clamps (the docked flow needs none). */
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 })

  const floating = stage.placement !== null
  const placement = floating ? (stage.placement as StagePlacement) : null

  const commit = useCallback(
    (next: StageState): void => {
      setStageState(storage, slot, next)
    },
    [storage, slot],
  )

  const toggleCollapsed = useCallback((): void => {
    commit({ placement: stage.placement, collapsed: !stage.collapsed })
  }, [commit, stage.placement, stage.collapsed])

  const dock = useCallback((): void => {
    commit({ placement: null, collapsed: stage.collapsed })
  }, [commit, stage.collapsed])

  // Measure the floating panel so clamps know its box. Re-measured when the mode or the
  // collapse flips (the compact pill is a different height than the tube).
  useEffect(() => {
    const el = rootRef.current
    if (!el || !floating) return
    const rect = el.getBoundingClientRect()
    setSize({ width: rect.width, height: rect.height })
  }, [floating, stage.collapsed])

  // A restored placement can sit outside a since-resized window: pull it back on read
  // and whenever the window resizes under it. The clamp runs against the MEASURED size,
  // which is why the effect depends on it.
  useEffect(() => {
    if (!floating || !placement) return
    const clampToViewport = (): void => {
      const bounds = {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        stageWidth: size.width,
        stageHeight: size.height,
      }
      const clamped = clampStagePlacement(placement, bounds)
      if (clamped.x !== placement.x || clamped.y !== placement.y) commit({ ...stage, placement: clamped })
    }
    clampToViewport()
    window.addEventListener('resize', clampToViewport)
    return () => window.removeEventListener('resize', clampToViewport)
  }, [floating, placement, size.width, size.height, commit, stage])

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>): void => {
      // Only the primary button drags, and never from a control — the toggle, the pin,
      // anything the pointer lands on that acts is not a grab.
      if (event.button !== 0) return
      if ((event.target as Element).closest('button, a, input, textarea, select, [contenteditable]')) return
      const el = rootRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      dragRef.current = {
        pointerId: event.pointerId,
        originX: rect.left,
        originY: rect.top,
        grabX: event.clientX - rect.left,
        grabY: event.clientY - rect.top,
        moved: false,
      }
      // Undock the INSTANT the grab means business: `left/top` do nothing to an
      // in-flow element, so a docked stage is pinned to its measured viewport rect the
      // moment the drag can start moving it. React never owned these properties in
      // docked mode (the style prop is undefined there), so the re-render `setDragging`
      // triggers cannot clobber them — and `endDrag` clears them again if the press
      // never became a drag.
      if (!floating) {
        el.style.position = 'fixed'
        el.style.left = `${rect.left}px`
        el.style.top = `${rect.top}px`
        el.style.zIndex = '40'
        el.style.width = `${rect.width}px`
      }
      setDragging(true)
      el.setPointerCapture(event.pointerId)
    },
    [floating],
  )

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>): void => {
      const drag = dragRef.current
      const el = rootRef.current
      if (!drag || event.pointerId !== drag.pointerId || !el) return
      const next = clampStagePlacement(
        { x: event.clientX - drag.grabX, y: event.clientY - drag.grabY },
        {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          stageWidth: el.offsetWidth,
          stageHeight: el.offsetHeight,
        },
      )
      // Direct style writes: the drag never re-renders the vial's canvas or the pet's
      // interval. The store is committed once, on release.
      el.style.left = `${next.x}px`
      el.style.top = `${next.y}px`
      drag.moved = true
    },
    [],
  )

  const endDrag = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>): void => {
      const drag = dragRef.current
      const el = rootRef.current
      dragRef.current = null
      setDragging(false)
      if (!drag || event.pointerId !== drag.pointerId || !el) return
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId)
      // A press that never moved is not a drag: hand the element back to the flow
      // (undo the undock writes above) and touch the store not at all.
      if (!drag.moved) {
        el.style.position = ''
        el.style.left = ''
        el.style.top = ''
        el.style.zIndex = ''
        el.style.width = ''
        return
      }
      const rect = el.getBoundingClientRect()
      // The undock wrote a width so the pin-to-fixed jump kept the panel's box; the
      // floating mode sizes fit-content, so hand the axis back before the commit.
      el.style.width = ''
      const clamped = clampStagePlacement(
        { x: rect.left, y: rect.top },
        {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          stageWidth: rect.width,
          stageHeight: rect.height,
        },
      )
      commit({ placement: clamped, collapsed: stage.collapsed })
    },
    [commit, stage.collapsed],
  )

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>): void => {
      if (!floating || !placement) return
      const step = event.shiftKey ? STAGE_NUDGE_PX * 4 : STAGE_NUDGE_PX
      const delta = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } }[
        event.key
      ]
      if (delta) {
        event.preventDefault()
        commit({ ...stage, placement: clampStagePlacement({ x: placement.x + delta.x, y: placement.y + delta.y }, {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          stageWidth: size.width || STAGE_EDGE_MARGIN,
          stageHeight: size.height || STAGE_EDGE_MARGIN,
        }) })
      } else if (event.key === 'Escape') {
        event.preventDefault()
        dock()
      }
    },
    [floating, placement, commit, stage, dock, size.width, size.height],
  )

  // Docked: the flow the vial and the pet have always lived in (one measure, same gap).
  // Floating: a fixed glass panel at the persisted placement. The style object is the
  // ONE seam between the two — the drag writes into it live, the store owns it at rest.
  const style: CSSProperties | undefined = floating && placement
    ? { position: 'fixed', left: placement.x, top: placement.y, zIndex: 40 }
    : undefined

  const panel = (
    <div
      ref={rootRef}
      role="group"
      aria-label={STAGE_ARIA_LABEL}
      data-context-stage
      data-stage-mode={floating ? 'floating' : 'docked'}
      data-stage-collapsed={stage.collapsed || undefined}
      data-stage-dragging={dragging || undefined}
      tabIndex={floating ? 0 : -1}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      style={style}
      className={cn(
        'flex select-none flex-col gap-3',
        'touch-none',
        // A grab cursor wherever the drag can start (not over the buttons — the
        // closest() check in onPointerDown keeps those clicks honest).
        'cursor-grab',
        dragging && 'cursor-grabbing',
        // The glass shell reads as soon as the stage leaves the flow — including the
        // frame of a docked drag, so the undock never flashes an unshelled stage.
        (floating || dragging) && 'bv-glass bv-glass--raised rounded-2xl p-2.5',
      )}
    >
      {/* `w-fit`: the reading and its controls are one cluster — a stretched row
          left the toggle adrift in ~600px of nothing once the stage landed in the
          composer's 830px measure. */}
      <div className="flex w-fit items-center gap-1.5">
        {stage.collapsed ? (
          <VialCompact usage={usage} streaming={streaming} fallbackContextWindow={fallbackContextWindow} />
        ) : (
          <Vial usage={usage} streaming={streaming} fallbackContextWindow={fallbackContextWindow} />
        )}
        {/* The toggle ON the big context: collapse to the one-line reading, expand back.
            A real button — Tab reaches it, and the pointerdown guard leaves its clicks
            to it. */}
        <IconButton
          size="icon-xs"
          onClick={toggleCollapsed}
          aria-label={stage.collapsed ? STAGE_EXPAND_LABEL : STAGE_COLLAPSE_LABEL}
          title={stage.collapsed ? STAGE_EXPAND_LABEL : STAGE_COLLAPSE_LABEL}
          data-stage-toggle
          className="shrink-0"
        >
          {stage.collapsed ? <ChevronsUp className="size-3.5" aria-hidden /> : <ChevronsDown className="size-3.5" aria-hidden />}
        </IconButton>
        {floating && (
          <IconButton
            size="icon-xs"
            onClick={dock}
            aria-label={STAGE_DOCK_LABEL}
            title={STAGE_DOCK_LABEL}
            data-stage-dock
            className="shrink-0"
          >
            <Pin className="size-3.5" aria-hidden />
          </IconButton>
        )}
      </div>
      {/* The character rides along: the pet is part of the unit the user drags. Its
          signals are passed through untouched — the stage owns placement, not moods. */}
      <CompanionStrip streaming={streaming} awaitingApproval={awaitingApproval} />
    </div>
  )

  // A floating stage renders through a PORTAL to document.body. Two reasons, one
  // mechanism: `position: fixed` is only viewport-fixed when NO ancestor establishes a
  // containing block, and the pane columns do exactly that while their `bv-pane-enter`
  // arrival animation runs (a transform, however brief) — a stage that mounts floating
  // inside one renders relative to the pane for the animation's duration and SNAPS to
  // its placement when it ends. At the body it is viewport-fixed from the first frame,
  // and it also escapes the side panel's clipping: a dragged stage is a window-level
  // object, not a pane-local one. Docked, the stage stays right where the flow put it.
  return floating && placement ? createPortal(panel, document.body) : panel
}
