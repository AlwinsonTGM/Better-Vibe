import { useEffect, useRef, type JSX } from 'react'
import { cn } from '../lib/utils'
import {
  SPECIES_OPTIONS,
  setCompanionSpecies,
  speciesLabel,
  useCompanionSpecies,
  type SpeciesOption,
} from './companions-store'
import { FRAME_CELLS_H, FRAME_CELLS_W, phaseFor, renderCompanion } from './rig'
import type { SpeciesId } from './pixel-art'

/**
 * Settings > Appearance > Pixel companion (V4): which pet idles above the composer.
 *
 * Mirrors the Palette control's shape — a row of tiles, the live one marked, a caption naming
 * the choice — because picking a pet is the same kind of choice as picking a palette family:
 * pure display state, applied live, persisted in `localStorage`. Each tile draws the species'
 * real idle frame through the same rig the strip uses, at a smaller whole-pixel cell size, so
 * the preview cannot drift from what the composer shows.
 */

/** CSS px per cell in a thumbnail — two thirds of the strip's `PX`, still a whole number. */
const PREVIEW_PX = 2
const PREVIEW_WIDTH = FRAME_CELLS_W * PREVIEW_PX
const PREVIEW_HEIGHT = FRAME_CELLS_H * PREVIEW_PX

export function CompanionControl(): JSX.Element {
  const species = useCompanionSpecies()

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="grid w-full grid-cols-4 gap-2" role="group" aria-label="Pixel companion">
        {SPECIES_OPTIONS.map((option) => (
          <SpeciesTile
            key={option.id}
            option={option}
            active={option.id === species}
            onSelect={() => setCompanionSpecies(window.localStorage, option.id)}
          />
        ))}
      </div>
      <p className="text-[12px] text-muted-foreground">
        <span className="font-medium text-foreground">{speciesLabel(species)}</span> — reacts to
        the agent: it idles between turns, hops while a turn streams, and holds an alert pose
        while a permission request waits on you.
      </p>
      {/* Visible §7(b) attribution: the species art is Obsidian Prism's (see NOTICE.md here). */}
      <p className="text-[11px] text-muted-foreground/80">
        Pixel mascot art adapted from Obsidian Prism by RMvdesi (GPL-3.0-only; modified).
      </p>
    </div>
  )
}

function SpeciesTile({
  option,
  active,
  onSelect,
}: {
  option: SpeciesOption
  active: boolean
  onSelect: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      title={option.character}
      className={cn(
        'flex flex-col items-center gap-1 rounded-lg border p-1.5 transition-colors outline-none',
        'focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40',
      )}
    >
      <SpeciesPreview species={option.id} />
      <span className={cn('text-[12.5px] font-medium', active ? 'text-primary' : 'text-foreground')}>
        {option.label}
      </span>
    </button>
  )
}

/** The species' idle pose, drawn once — a still, not a fourth ticking canvas in Settings. */
function SpeciesPreview({ species }: { species: SpeciesId }): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)))
    canvas.width = PREVIEW_WIDTH * dpr
    canvas.height = PREVIEW_HEIGHT * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    renderCompanion(ctx, { species, mood: 'idle', tick: phaseFor(species), pxSize: PREVIEW_PX })
  }, [species])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="block"
      style={{ width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT }}
    />
  )
}
