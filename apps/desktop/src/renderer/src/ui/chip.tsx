import type { ComponentProps, JSX } from 'react'
import { Glass } from 'glisse'
import { cn } from '../lib/utils'

/**
 * An inline `icon + label + chevron` group (context chips: local / git-branch /
 * model) on glisse's glass: a small-radius capsule that frosts whatever it sits
 * over, tinted and lit through the `--lg-*` bridge in `theme/liquid-glass.css`.
 * It is a label rather than a control, so it takes the material itself (`Glass`)
 * instead of a button, and it is not `interactive` — no press springs.
 *
 * Compose freely:
 *
 *   <Chip><Monitor className="size-4" /> local <ChevronDown className="size-3.5" /></Chip>
 *
 * `active` lifts it to the accent text colour.
 */
export function Chip({
  className,
  active = false,
  ...props
}: ComponentProps<'div'> & { active?: boolean }): JSX.Element {
  return (
    <Glass
      data-slot="chip"
      data-active={active || undefined}
      className={cn(
        // The glass's shape is its border radius (glisse skill, rules/glass.md);
        // padding and type stay the kit's, so `cn` last lets call sites adjust.
        'inline-flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-sm text-muted-foreground transition-colors',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0',
        active && 'text-primary',
        className,
      )}
      {...props}
    />
  )
}
