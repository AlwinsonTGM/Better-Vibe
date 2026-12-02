import type { ComponentProps, JSX } from 'react'
import { cn } from '../lib/utils'

/**
 * A native multi-line text field, on the glass material.
 *
 * glisse ships no `Textarea` — the skill's conversion table says so outright and
 * keeps the project's own (`_research/glisse/skills/glisse/SKILL.md`, "There is no
 * Glisse `Textarea` … keep the project's own, and put it on `Glass` where it
 * should be glass"). It is not wrapped in `Glass` either: a control inside glass
 * is exactly what that rule forbids, and a well that receives light is the
 * opposite of a raised surface.
 *
 * So the well is hand-built from what the rest of the app's glass already reads:
 * a translucent canvas tone (`bg-background/55`), the bridge's frost (the
 * documented `--lg-blur` from `theme/liquid-glass.css`), Prism's 1px alpha edge
 * (`border-border`), the donor's polarity-aware sunken inset (`--bv-sunken-inset`,
 * dark insets in dark quadrants and light ones in light, from
 * `theme/prism-tokens.css`) and an accent focus glow. `field-sizing-content` lets
 * it grow with its content; consumers can still override to a fixed `resize`.
 */
export function Textarea({
  className,
  ...props
}: ComponentProps<'textarea'>): JSX.Element {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex field-sizing-content min-h-16 w-full rounded-lg border border-border px-3 py-2 text-sm text-foreground outline-none transition-colors',
        'bg-background/55 shadow-[var(--bv-sunken-inset,inset_0_1px_2px_rgb(0_0_0/0.06))] backdrop-blur-[var(--lg-blur,20px)]',
        'placeholder:text-muted-foreground',
        'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25',
        'disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}
