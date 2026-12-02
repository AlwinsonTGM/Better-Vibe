import type { JSX } from 'react'
import { cn } from '../lib/utils'
import { useThemeState } from '../shell/resolved-theme-store'
import { PALETTES, paletteOption, paletteQuadrantLabel, type PaletteOption } from './palette-store'
import { setPalette, usePalette } from './prism-theme'

/**
 * Settings > Appearance > Palette: the Prism family switcher. Three families × the
 * light/dark choice made in the Theme control above yield the six donor quadrants, so
 * both controls together are the full theme matrix. Each tile previews the family at
 * the CURRENT light/dark resolution (sidebar band, canvas, accent) and the caption
 * names the exact quadrant that is live — Obsidian Dark, Daylight Crystal, and so on.
 */
export function PaletteControl(): JSX.Element {
  const palette = usePalette()
  const { resolved } = useThemeState()

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="grid w-full grid-cols-3 gap-2" role="group" aria-label="Palette family">
        {PALETTES.map((option) => (
          <PaletteTile
            key={option.id}
            option={option}
            active={option.id === palette}
            resolved={resolved}
            onSelect={() => setPalette(window.localStorage, option.id)}
          />
        ))}
      </div>
      <p className="text-[12px] text-muted-foreground">
        <span className="font-medium text-foreground">
          {paletteQuadrantLabel(palette, resolved)}
        </span>{' '}
        — {paletteOption(palette).character}
      </p>
      {/* Visible §7(b) attribution: the palettes are adapted from Obsidian Prism.
          Notices: THIRD_PARTY_NOTICES.md + docs/licenses/obsidian-prism/. */}
      <p className="text-[11px] text-muted-foreground/80">
        Palettes adapted from Obsidian Prism by RMvdesi (GPL-3.0-only; modified).
      </p>
    </div>
  )
}

function PaletteTile({
  option,
  active,
  resolved,
  onSelect,
}: {
  option: PaletteOption
  active: boolean
  resolved: 'light' | 'dark'
  onSelect: () => void
}): JSX.Element {
  const swatch = option[resolved]
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      title={resolved === 'dark' ? option.darkLabel : option.lightLabel}
      className={cn(
        'flex flex-col gap-1.5 rounded-lg border p-1.5 text-left transition-colors outline-none',
        'focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40',
      )}
    >
      {/* The family's own canvas, with its sidebar band and accent — the donor's
          three load-bearing colours, at the theme this app is currently in. */}
      <span
        aria-hidden
        className="relative block h-9 overflow-hidden rounded-[6px] border border-foreground/15"
        style={{ background: swatch.canvas }}
      >
        <span
          className="absolute inset-y-0 left-0 w-1/3"
          style={{ background: swatch.sidebar }}
        />
        <span
          className="absolute right-1 bottom-1 size-1.5 rounded-full"
          style={{ background: swatch.accent }}
        />
      </span>
      <span className="flex items-center gap-1 px-0.5">
        <span className={cn('text-[12.5px] font-medium', active ? 'text-primary' : 'text-foreground')}>
          {option.label}
        </span>
      </span>
    </button>
  )
}
