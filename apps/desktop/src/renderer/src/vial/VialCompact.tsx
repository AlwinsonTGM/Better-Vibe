import type { JSX } from 'react'
import { cn } from '../lib/utils'
import { VIAL_MODEL_MAX_HINT } from './vial-state'
import {
  deriveVialReading,
  vialLabel,
  vialSummary,
  type VialReading,
} from './vial-state'
import type { ContextUsage } from '../conversation/reducer'

/**
 * The context vial's collapsed reading: one glass pill line — the same numbers the big
 * tube's label spells out, without the tube. This is what the stage's collapse toggle
 * (see `hud/ContextStage.tsx`) swaps in: the big display becomes the user's call, and
 * while collapsed there is no canvas and no WebGL surface at all (the full `Vial`
 * unmounts), so a collapsed stage is also the cheapest one.
 *
 * The reading itself is the SAME pure derivation (`vial-state.ts`) — this component
 * cannot disagree with the tube's numbers, only with its size. It keeps the `data-vial`
 * attributes the e2e selectors count on (`data-vial-fill`, `data-vial-window-source`),
 * plus `data-vial-mode="compact"` so a test can tell the two presentations apart.
 */
export function VialCompact({
  usage,
  streaming,
  fallbackContextWindow = null,
}: {
  usage: ContextUsage | null
  /** A turn is in flight — shown as a marker, as the big label's "streaming" word is. */
  streaming: boolean
  /** The active model's configured `max_context_length`: the fallback denominator. */
  fallbackContextWindow?: number | null
}): JSX.Element {
  const reading: VialReading = deriveVialReading({ usage, streaming, fallbackContextWindow })
  const label = vialLabel(reading)

  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-2 rounded-full bg-foreground/[0.04] px-2.5 py-1.5',
        'text-[11px] text-muted-foreground ring-1 ring-inset ring-foreground/10',
      )}
      data-vial
      data-vial-mode="compact"
      data-vial-fill={reading.fill.toFixed(3)}
      data-vial-window-source={label.windowSource}
      title={vialSummary(reading)}
    >
      <span className="uppercase tracking-[0.09em]">context</span>
      <span className="font-mono tabular-nums text-foreground">{label.tokens}</span>
      <span
        className="font-mono tabular-nums"
        title={label.windowSource === 'model-max' ? VIAL_MODEL_MAX_HINT : undefined}
      >
        / {label.window}
      </span>
      {label.percent !== null && <span className="font-mono tabular-nums">{label.percent}</span>}
      {label.streaming && <span className="uppercase tracking-[0.09em]">live</span>}
    </div>
  )
}
