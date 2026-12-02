import type { ChangeEvent, ChangeEventHandler, ComponentProps, JSX, ReactNode } from 'react'
import { useCallback, useRef } from 'react'
import { Input as GlassInput } from 'glisse'

/** The heights glisse gives a field, in px: `sm` 28, `md` 32, `lg` 40. */
export type InputSize = 'sm' | 'md' | 'lg'

/**
 * `size` changes meaning (glisse's `sm`/`md`/`lg` heights, not the HTML character
 * width), and `ref` is deliberately not exposed: the wrapper keeps its own ref on
 * the `<input>` to answer `onChange`, and a second one would silently take it.
 */
export type InputProps = Omit<
  ComponentProps<'input'>,
  'size' | 'value' | 'defaultValue' | 'onChange' | 'ref'
> & {
  /** A string, or anything React would stringify into the field. */
  value?: string | number | readonly string[]
  defaultValue?: string | number | readonly string[]
  /** React's own handler, as every call site writes it — see {@link Input}. */
  onChange?: ChangeEventHandler<HTMLInputElement>
  /** `md` by default: 32px, two pixels under the 36px box this replaced. */
  size?: InputSize
  /** A glyph before the text (glisse's `icon`). */
  icon?: ReactNode
  /** What sits at the field's far end: a unit, a key, a button. */
  trailing?: ReactNode
  /** A clear button, once the field has text. */
  clearable?: boolean
}

/**
 * An event-shaped view of glisse's `onValueChange` for the call sites that still
 * take a React event.
 *
 * glisse's `Input` has no `onChange` at all: `InputProps` omits it and takes
 * `onValueChange(next: string)` instead (`_research/glisse/src/input.tsx:14-18`;
 * the skill states the rule in `skills/glisse/SKILL.md`, "There is no onChange").
 * The kit's consumers all read `event.target.value`, so the wrapper synthesizes
 * the event. `target`/`currentTarget` are a view of the live `<input>` — the same
 * node's prototype, so `name`, `id`, `type` and `dataset` still answer — except
 * `value`, which is the string glisse just reported. It is taken from there and
 * not from the DOM because a controlled field's node still holds the OLD text at
 * the moment glisse's clear button reports `""`.
 */
function changeEvent(element: HTMLInputElement | null, value: string): ChangeEvent<HTMLInputElement> {
  // A *view* of the element, never the element: defining `value` on the element
  // itself would write into the field and fight the caret. The view inherits it,
  // so `name`, `id`, `type`, `dataset` and `closest()` still answer.
  const target: object = element ? Object.create(element) : {}
  Object.defineProperty(target, 'value', { value, enumerable: true })
  return {
    type: 'change',
    target,
    currentTarget: target,
    bubbles: true,
    cancelable: false,
    defaultPrevented: false,
    preventDefault: () => {},
    isDefaultPrevented: () => false,
    stopPropagation: () => {},
    isPropagationStopped: () => false,
    persist: () => {},
  } as unknown as ChangeEvent<HTMLInputElement>
}

/**
 * A single-line text field, on glisse's Liquid Glass `Input`.
 *
 * The material is glisse's, themed once by `theme/liquid-glass.css` through the
 * `--lg-*` properties — nothing here restyles it. What the wrapper owns is the
 * API: `onChange` stays a React event (translated to/from glisse's
 * `onValueChange`), `value` keeps its native type, and `data-slot="input"` still
 * lands on the `<input>` element the events come from.
 *
 * `className` is glisse's — it decorates the glass shell (the element that
 * carries the pill), which is where layout belongs (`flex-1`, `min-w-0`). It
 * cannot change the material, and it cannot change the height or the text size:
 * glisse's own rules for those are unlayered, so they outrank Tailwind's layered
 * utilities by design. Height comes from `size`.
 *
 * Two defaults are set here rather than by every consumer: `size="md"` (32px —
 * it keeps the dense forms in Settings and the Bot/Routine editors tidy, and it
 * is what `SelectTrigger` matches) and `max-width: none` (glisse caps a field at
 * 360px; these forms are full width). The focus ring is glisse's own
 * (`data-focus-ring`, `--lg-ring`), so no `outline` or `ring` utilities here.
 */
export function Input({
  className,
  style,
  size = 'md',
  value,
  defaultValue,
  onChange,
  ...props
}: InputProps): JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null)
  const handleValueChange = useCallback(
    (next: string) => onChange?.(changeEvent(inputRef.current, next)),
    [onChange],
  )

  return (
    <GlassInput
      {...props}
      ref={inputRef}
      data-slot="input"
      size={size}
      className={className}
      style={{ maxWidth: 'none', ...style }}
      value={value === undefined ? undefined : String(value)}
      defaultValue={defaultValue === undefined ? undefined : String(defaultValue)}
      onValueChange={onChange ? handleValueChange : undefined}
    />
  )
}
