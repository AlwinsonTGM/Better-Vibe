import { useEffect, useRef, type JSX } from 'react'
import { useEffectiveMotionTier } from '../motion'
import { TICK_MS } from './pixel-art'
import { useCompanionSpecies } from './companions-store'
import {
  FRAME_HEIGHT,
  FRAME_WIDTH,
  companionMood,
  phaseFor,
  renderCompanion,
  type CompanionMood,
  type CompanionSignals,
} from './rig'

/**
 * The pixel companion (V4, prism-v2): Obsidian Prism's procedural mascot, idling above the
 * composer and reacting to the agent.
 *
 * The ART and the rig are pure (`pixel-art.ts`, `rig.ts`); this component is only the host.
 * It owns the four things a pure rig cannot: a canvas, its device-pixel-ratio backing store,
 * the discrete tick that advances the pose, and the ONE piece of motion policy it needs.
 *
 * That policy comes from `motion/**` (V3), not from a local media query: the effective tier
 * is `off` when the user picked no motion in Settings OR when the OS asks for reduced motion,
 * and at `off` the pet renders a single static pose — the right pose for the state, held —
 * and starts no timer at all.
 *
 * The strip is decorative: the agent's state is already announced by the transcript's working
 * row and the permission prompt itself, so the canvas is `aria-hidden` rather than repeating
 * "working" to a screen reader on every turn. `data-companion-*` carries the state for tests.
 */

/**
 * Device pixel ratio clamped to whole numbers: at `PX = 3` CSS px per cell a fractional
 * ratio (1.25, 1.5) would leave half-pixel cell edges, and integer ratios are what keep the
 * art crisp — the same reason the donor clamps its own DPR.
 */
const MAX_DPR = 3

export function CompanionStrip({
  streaming,
  awaitingApproval,
}: CompanionSignals): JSX.Element {
  const motionOff = useEffectiveMotionTier() === 'off'
  const species = useCompanionSpecies()
  const mood: CompanionMood = companionMood({ streaming, awaitingApproval })
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(MAX_DPR, Math.max(1, Math.round(window.devicePixelRatio || 1)))
    canvas.width = FRAME_WIDTH * dpr
    canvas.height = FRAME_HEIGHT * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    // Each species starts at its own donor base phase, so switching pets does not look like
    // the same animation relabelled.
    let tick = phaseFor(species)
    const paint = (): void => renderCompanion(ctx, { species, mood, tick })
    paint()

    // Motion off: one static pose, no interval — the pet still shows the RIGHT pose for the
    // state, it just holds it.
    if (motionOff) return

    const timer = window.setInterval(() => {
      tick += 1
      paint()
    }, TICK_MS)
    return () => window.clearInterval(timer)
  }, [species, mood, motionOff])

  return (
    <div
      className="pointer-events-none flex select-none items-end"
      data-companion
      data-companion-species={species}
      data-companion-mood={mood}
      data-companion-motion={motionOff ? 'static' : 'tick'}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block"
        style={{ width: FRAME_WIDTH, height: FRAME_HEIGHT }}
      />
    </div>
  )
}
