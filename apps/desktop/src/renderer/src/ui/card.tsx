import type { ComponentProps, JSX } from 'react'
import { Glass } from 'glisse'
import { cn } from '../lib/utils'

/**
 * A surface container (composer card, sign-in card, panels' inner blocks), now
 * glisse's Liquid Glass: translucent tint, backdrop frost and the lit rim, all
 * themed through the `--lg-*` bridge — the same material as the new-chat hero's
 * composer, so the hero → thread transition keeps one material language. The
 * radius still comes from the utility layer (`rounded-2xl` by default) because
 * glass takes its shape from `border-radius`. The Header/Title/Description/
 * Content/Footer parts mirror shadcn's card triad, restyled to our tokens.
 */
export function Card({ className, ...props }: ComponentProps<'div'>): JSX.Element {
  return (
    <Glass
      data-slot="card"
      className={cn(
        'flex flex-col gap-4 rounded-2xl p-6 text-foreground',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>): JSX.Element {
  return <div data-slot="card-header" className={cn('flex flex-col gap-1.5', className)} {...props} />
}

export function CardTitle({ className, ...props }: ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="card-title"
      className={cn('text-base font-semibold tracking-tight text-foreground', className)}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }: ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="card-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}

export function CardContent({ className, ...props }: ComponentProps<'div'>): JSX.Element {
  return <div data-slot="card-content" className={cn('flex flex-col gap-2', className)} {...props} />
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>): JSX.Element {
  return <div data-slot="card-footer" className={cn('flex items-center gap-2', className)} {...props} />
}
