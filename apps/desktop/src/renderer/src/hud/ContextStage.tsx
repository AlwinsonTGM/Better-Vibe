import { useCallback, type JSX } from 'react'
import { ChevronsDown, ChevronsUp } from 'lucide-react'
import { IconButton } from '../ui/icon-button'
import { Vial } from '../vial/Vial'
import { VialCompact } from '../vial/VialCompact'
import { CompanionStrip } from '../companions/CompanionStrip'
import type { ContextUsage } from '../conversation/reducer'
import { setStageState, useStageState, type StageSlot } from './stage-store'

/**
 * The context stage (V5, prism-v2): the vial and the pixel companion as ONE
 * toggleable unit docked above the Composer.
 *
 * `hud/**` owns what the two T2/V4 zones never wanted to own — the collapse. The
 * stage renders EXACTLY the layout the vial and the companion have always had:
 * the vial row, then the pet, in the composer's measure. The toggle on the stage
 * collapses the big tube to the compact one-line reading (`vial/VialCompact.tsx`).
 *
 * The floating placement (drag-to-undock, per-slot persisted spot, pin to return)
 * shipped in V5 and was removed: the restored panel could sit offscreen, its
 * body portal stayed over the new-session screen after its conversation hid, and
 * its pin could land where no pointer could reach it.
 */

/** Live label for the stage's group role. */
const STAGE_ARIA_LABEL = 'Context vial and companion'

/** The collapse toggle's accessible names. */
const STAGE_COLLAPSE_LABEL = 'Collapse the context vial to one line'
const STAGE_EXPAND_LABEL = 'Expand the context vial'

export function ContextStage({
  slot,
  usage,
  streaming,
  fallbackContextWindow = null,
  awaitingApproval,
}: {
  /** Which conversation column this stage belongs to — the persisted collapse is per slot. */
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

  const toggleCollapsed = useCallback((): void => {
    setStageState(storage, slot, { collapsed: !stage.collapsed })
  }, [storage, slot, stage.collapsed])

  return (
    <div
      role="group"
      aria-label={STAGE_ARIA_LABEL}
      data-context-stage
      data-stage-collapsed={stage.collapsed || undefined}
      className="flex select-none flex-col gap-3"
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
        {/* The toggle ON the big context: collapse to the one-line reading, expand back. */}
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
      </div>
      {/* The character rides along with the reading: the pet is part of the unit.
          Its signals are passed through untouched — the stage owns the collapse,
          not moods. */}
      <CompanionStrip streaming={streaming} awaitingApproval={awaitingApproval} />
    </div>
  )
}
