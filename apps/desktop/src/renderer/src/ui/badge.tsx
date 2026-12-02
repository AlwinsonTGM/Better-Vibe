import type { JSX } from 'react'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../lib/utils'

/**
 * A small pill label (history / needs-attention counters, status tags), now of
 * liquid glass: a wash of the variant's tone over what's behind it, frosted by
 * `backdrop-blur` at the bridge's own radius (`--lg-blur`, set in
 * `theme/liquid-glass.css`) and lit by a 1px specular along the top edge. Nothing
 * is opaque, so the pill still shows the Prism surface underneath.
 *
 * It deliberately does NOT become glisse's `Glass`: a badge is polymorphic (it
 * renders as a `<span>`, or onto a custom element through `render`) and glisse's
 * `Glass` is a fixed `<div>`. Keeping `useRender` keeps that API.
 */
export const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-xs font-medium backdrop-blur-[var(--lg-blur)] [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        // Filled accent glass: the accent itself, let through just enough to frost.
        default: 'bg-primary/90 text-primary-foreground shadow-[inset_0_1px_0_var(--bv-specular-color)]',
        // Tinted glass pills: a wash of the tone, a hairline rim of the same tone,
        // and the Prism specular across the top.
        accent:
          'border border-primary/30 bg-primary/10 text-primary shadow-[inset_0_1px_0_var(--bv-specular-color)]',
        destructive:
          'border border-destructive/30 bg-destructive/10 text-destructive shadow-[inset_0_1px_0_var(--bv-specular-color)]',
        ok: 'border border-success/30 bg-success/10 text-success shadow-[inset_0_1px_0_var(--bv-specular-color)]',
        outline:
          'border border-border bg-foreground/5 text-foreground shadow-[inset_0_1px_0_var(--bv-specular-color)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export function Badge({
  className,
  variant,
  render,
  ...props
}: useRender.ComponentProps<'span'> & VariantProps<typeof badgeVariants>): JSX.Element {
  return useRender({
    defaultTagName: 'span',
    render,
    props: mergeProps<'span'>(
      { className: cn(badgeVariants({ variant }), className) },
      props,
    ),
  })
}
