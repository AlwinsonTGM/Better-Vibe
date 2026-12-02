import type { ComponentProps, JSX } from 'react'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { Glass } from 'glisse'
import { X } from 'lucide-react'
import { cn } from '../lib/utils'
import { IconButton } from './icon-button'

/**
 * A modal dialog over base-ui's Dialog (Root/Trigger/Portal/Backdrop/Popup/Title/…).
 * The panel is a raised Liquid Glass card — glisse's material on base-ui's own popup
 * element (`render={<Glass variant="regular" />}`), so the scrim, role, focus trap and
 * close semantics stay base-ui's — at `rounded-2xl` (20px), with a ghost close button in
 * the corner. The dimming backdrop is unchanged: the glass frosts the scrim with the page
 * behind it, which is what keeps body text readable on the tint.
 */
export const Dialog = BaseDialog.Root
export const DialogTrigger = BaseDialog.Trigger
export const DialogPortal = BaseDialog.Portal
export const DialogClose = BaseDialog.Close

export function DialogBackdrop({
  className,
  ...props
}: ComponentProps<typeof BaseDialog.Backdrop>): JSX.Element {
  return (
    <BaseDialog.Backdrop
      data-slot="dialog-backdrop"
      className={cn('fixed inset-0 z-50 bg-black/30', className)}
      {...props}
    />
  )
}

export function DialogContent({
  className,
  children,
  showCloseButton = true,
  style,
  ...props
}: ComponentProps<typeof BaseDialog.Popup> & {
  showCloseButton?: boolean
}): JSX.Element {
  return (
    <DialogPortal>
      <DialogBackdrop />
      <BaseDialog.Popup
        data-slot="dialog-content"
        render={<Glass variant="regular" />}
        className={cn(
          'top-1/2 left-1/2 z-50 w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6 text-foreground outline-none',
          className,
        )}
        {...props}
        style={{
          // glisse's `.lg-glass` declares `position: relative` in an unlayered rule, which
          // outranks Tailwind's layered `fixed` utility, so the panel takes its fixed
          // centring from inline style (the one property the material claims).
          position: 'fixed',
          ...style,
        }}
      >
        {children}
        {showCloseButton && (
          <BaseDialog.Close
            render={<IconButton size="icon-sm" className="absolute top-3 right-3" />}
            aria-label="Close"
          >
            <X className="size-4" />
          </BaseDialog.Close>
        )}
      </BaseDialog.Popup>
    </DialogPortal>
  )
}

export function DialogHeader({
  className,
  ...props
}: ComponentProps<'div'>): JSX.Element {
  return (
    <div data-slot="dialog-header" className={cn('flex flex-col gap-1.5', className)} {...props} />
  )
}

export function DialogFooter({
  className,
  ...props
}: ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="dialog-footer"
      className={cn('mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  )
}

export function DialogTitle({
  className,
  ...props
}: ComponentProps<typeof BaseDialog.Title>): JSX.Element {
  return (
    <BaseDialog.Title
      data-slot="dialog-title"
      className={cn('text-base font-semibold text-foreground', className)}
      {...props}
    />
  )
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof BaseDialog.Description>): JSX.Element {
  return (
    <BaseDialog.Description
      data-slot="dialog-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}
