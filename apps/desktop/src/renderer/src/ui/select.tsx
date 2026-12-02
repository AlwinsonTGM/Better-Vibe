import type { ComponentProps, JSX } from 'react'
import { Select as BaseSelect } from '@base-ui/react/select'
import { Glass } from 'glisse'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../lib/utils'
import { menuSurfaceClass } from './menu-styles'

/**
 * A listbox select over base-ui's Select (Root/Trigger/Value/Positioner/Popup/
 * Item/…). shadcn's base-ui `select.tsx`, with its `cn-select-*` tokens swapped for
 * real utilities on our tokens and its icon-registry placeholders swapped for lucide
 * (ChevronDown trigger icon, Check item indicator). Used for the model/effort pickers.
 *
 * The Trigger — and only the Trigger — is glass: glisse's `Select` is a native
 * `<select>`, which would cost the composed Value/Popup/Item parts, the listbox
 * semantics and the labels the model/effort pickers are found by. So the pill is
 * hand-built on the same recipe as {@link Textarea}'s well, inverted: a raised,
 * translucent `--secondary` fill, the bridge's frost (`--lg-blur`), Prism's 1px
 * alpha edge, a 1px specular line on the lit edge (`--bv-specular-color`) and the
 * accent's focus glow. The popup surface stays `menuSurfaceClass`, which its own
 * owner converts.
 */
export const Select = BaseSelect.Root
export const SelectValue = BaseSelect.Value
export const SelectGroup = BaseSelect.Group

export function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof BaseSelect.Trigger>): JSX.Element {
  return (
    <BaseSelect.Trigger
      data-slot="select-trigger"
      className={cn(
        // `h-8` and `rounded-full`: the 32px pill glisse's `Input` uses at
        // `size="md"`, so a picker and a text field sit on the same line.
        'flex h-8 w-fit items-center justify-between gap-2 rounded-full border border-border bg-secondary/60 px-3 text-sm text-foreground outline-none transition-colors',
        'shadow-[inset_0_1px_0_0_var(--bv-specular-color,rgb(255_255_255/0.1))] backdrop-blur-[var(--lg-blur,20px)]',
        'hover:bg-primary/15 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 disabled:pointer-events-none disabled:opacity-50',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0',
        className,
      )}
      {...props}
    >
      {children}
      <BaseSelect.Icon render={<ChevronDown className="size-4 text-muted-foreground" />} />
    </BaseSelect.Trigger>
  )
}

export function SelectContent({
  className,
  children,
  side = 'bottom',
  sideOffset = 4,
  align = 'center',
  alignOffset = 0,
  ...props
}: ComponentProps<typeof BaseSelect.Popup> &
  Pick<
    ComponentProps<typeof BaseSelect.Positioner>,
    'align' | 'alignOffset' | 'side' | 'sideOffset'
  >): JSX.Element {
  return (
    <BaseSelect.Portal>
      <BaseSelect.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        className="z-50"
      >
        <BaseSelect.Popup
          // The popup element itself is a glisse Glass (the same `render` swap
          // the Menu family uses), so the select's listbox gets the lit rim and
          // the live-page bend — parity with the menus, instead of the
          // class-only frost `menuSurfaceClass` can carry.
          render={<Glass variant="regular" />}
          data-slot="select-content"
          className={cn(
            'z-50 max-h-(--available-height) min-w-32 overflow-y-auto py-1',
            menuSurfaceClass,
            className,
          )}
          {...props}
        >
          {/* `List` is the element that carries `role="listbox"` + registers the
             scroll/positioning container in base-ui — keep children inside it. */}
          <BaseSelect.List>{children}</BaseSelect.List>
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  )
}

export function SelectItem({
  className,
  children,
  ...props
}: ComponentProps<typeof BaseSelect.Item>): JSX.Element {
  return (
    <BaseSelect.Item
      data-slot="select-item"
      className={cn(
        'relative flex cursor-default items-center gap-2 py-1.5 pr-8 pl-3 outline-none select-none',
        // A quiet highlight wash, matching the menu family: the selected row
        // carries its check, not a fill (vision pass 2).
        'data-[highlighted]:bg-primary/15 data-[highlighted]:text-foreground',
        'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0',
        className,
      )}
      {...props}
    >
      <BaseSelect.ItemText>{children}</BaseSelect.ItemText>
      <BaseSelect.ItemIndicator className="absolute right-3 flex items-center">
        <Check className="size-4" />
      </BaseSelect.ItemIndicator>
    </BaseSelect.Item>
  )
}

export function SelectGroupLabel({
  className,
  ...props
}: ComponentProps<typeof BaseSelect.GroupLabel>): JSX.Element {
  return (
    <BaseSelect.GroupLabel
      data-slot="select-label"
      className={cn('px-3 py-1.5 text-xs text-muted-foreground', className)}
      {...props}
    />
  )
}

export function SelectSeparator({
  className,
  ...props
}: ComponentProps<typeof BaseSelect.Separator>): JSX.Element {
  return (
    <BaseSelect.Separator
      data-slot="select-separator"
      className={cn('my-1 h-px bg-border', className)}
      {...props}
    />
  )
}
