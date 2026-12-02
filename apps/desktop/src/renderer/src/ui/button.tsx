import type { ComponentProps, JSX } from 'react'
import { Button as GlassButton } from 'glisse'
import { cva } from 'class-variance-authority'
import { cn } from '../lib/utils'

/**
 * The kit's button, on glisse's liquid glass (`_research/glisse/src/button.tsx`).
 * The library draws the material, its hover lighting, its press springs, its
 * focus ring (`outline: 2px solid var(--lg-ring)`) and its disabled state, all
 * themed through the `--lg-*` bridge in `theme/liquid-glass.css` — nothing here
 * restyles it. What survives in this module is the *mapping* from the kit's
 * stable vocabulary (`variant` / `size`) onto glisse's, plus the one variant
 * glisse has no counterpart for: `link`.
 *
 * `buttonVariants` stays exported for API stability (`ui/index.ts` re-exports
 * it) and now carries only what the kit still owns: the plain link look. Every
 * glass variant returns nothing — the old `bg-primary` / `hover:bg-primary/10`
 * colour and hover utilities are gone because they fight glisse's own states.
 * The `size` axis went with them: glisse sizes buttons itself (28 / 32 / 40 px
 * via `data-size`, `.lg-button[data-size]` in `_research/glisse/src/styles.css`).
 */
export const buttonVariants = cva('', {
  variants: {
    variant: {
      // The primary action: `variant="filled"` (glisse's accent fill). Mapped in `Button`.
      default: '',
      // Everything that isn't primary is plain glass — glisse's default, no prop.
      outline: '',
      secondary: '',
      ghost: '',
      // glisse's own `destructive` prop: red glass, white label.
      destructive: '',
      // The interrupt action (#103): plain glass, like outline/secondary.
      stop: '',
      // No glisse counterpart, so this one stays a plain, non-glass <button>.
      link: 'inline-flex items-center gap-2 rounded-md text-sm font-medium text-primary underline-offset-4 transition-colors outline-none select-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-50',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
})

export type ButtonVariant = 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive' | 'link' | 'stop'

/** The kit's historical size vocabulary, kept so call sites don't change. */
export type ButtonSize = 'default' | 'xs' | 'sm' | 'lg' | 'icon' | 'icon-xs' | 'icon-sm' | 'icon-lg'

/**
 * Our pixel sizes onto glisse's three (28 / 32 / 40 px). The `icon*` sizes become
 * glisse's icon-only button — a circle as wide as it is tall
 * (`.lg-button[data-icon="only"]`), which is the intended Apple look.
 */
const GLISSE_SIZE: Record<ButtonSize, 'sm' | 'md' | 'lg'> = {
  default: 'md',
  xs: 'sm',
  sm: 'sm',
  lg: 'lg',
  icon: 'md',
  'icon-xs': 'sm',
  'icon-sm': 'md',
  'icon-lg': 'md',
}

type GlassButtonProps = ComponentProps<typeof GlassButton>

/**
 * glisse's own knobs (`variant`, `size`, `icon`, `destructive`, `loading`, `tint`)
 * are ours to map, not to hand through: the kit's `variant` / `size` keep their
 * meaning. Every native button prop the old base-ui Button accepted — `onClick`,
 * `disabled`, `title`, `aria-*`, `autoFocus`, `type`, `form`, `value`, … — is
 * still accepted (glisse spreads the rest onto its `<button>`).
 */
export type ButtonProps = Omit<
  GlassButtonProps,
  'variant' | 'size' | 'icon' | 'destructive' | 'loading' | 'tint'
> & {
  variant?: ButtonVariant
  size?: ButtonSize
  /**
   * Red glass without giving up the `variant`/`size` vocabulary — for a
   * destructive action on an otherwise ghost-shaped button ("Delete" rows),
   * where the old kit hand-tinted with `text-destructive` utilities. This is
   * glisse's own `destructive` material (white label, red glass), per its rule:
   * "Button has destructive. Don't tint it red yourself."
   */
  destructive?: boolean
}

export function Button({
  className,
  variant = 'default',
  size = 'default',
  destructive,
  children,
  ...props
}: ButtonProps): JSX.Element {
  // glisse has no link variant, so `link` stays the kit's own text button.
  if (variant === 'link') {
    return (
      <button
        type="button"
        data-slot="button"
        className={cn(buttonVariants({ variant: 'link' }), className)}
        {...props}
      >
        {children}
      </button>
    )
  }

  // glisse only renders the circle when the glyph arrives as `icon` with no
  // children (`.lg-button[data-icon="only"]`); don't add width/height overrides.
  const iconOnly = size.startsWith('icon')

  return (
    <GlassButton
      data-slot="button"
      size={GLISSE_SIZE[size]}
      variant={variant === 'default' ? 'filled' : undefined}
      destructive={variant === 'destructive' || destructive || undefined}
      icon={iconOnly ? children : undefined}
      // glisse appends this after its own classes, so call sites can still adjust
      // spacing and layout (`self-start`, `-ml-2`, `flex-none`, …).
      className={className}
      {...props}
    >
      {iconOnly ? undefined : children}
    </GlassButton>
  )
}
