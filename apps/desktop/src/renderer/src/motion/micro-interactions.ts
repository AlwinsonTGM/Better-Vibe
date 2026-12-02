/**
 * Micro-interaction springs — the donor's `bindMicroInteractions` ported onto `spring()`.
 *
 * Upstream: Obsidian Prism `motion-engine.js` (`bindMicroInteractions`, `findPressBtn`,
 * `isEditable`, and the press/hover steps inside `triggerIcon`) — GPL-3.0-only,
 * (C) 2026 RMvdesi. Modified for Better-Vibe: typed ESM; the donor's thought-content
 * exclusion rules and its icon registry are dropped (this app has neither), the opt-out
 * attribute is `data-no-press-spring`, the icon marker is `[data-anim-icon]` /
 * `[data-anim-icon-style]` with the host's own `<svg>` as the fallback, and the physics
 * are exported as data so a test can pin them. See docs/licenses/obsidian-prism/.
 *
 * The point is DELEGATION: one set of listeners on the document, installed once at boot
 * (`main.tsx`), finds the host by walking up from `event.target`. No component carries a
 * handler, a class or a ref for this, so every `button`, link, `[role="button"]`,
 * `summary` and `[data-icon-host]` in the app — including ones added later — behaves the
 * same way.
 *
 * The tier and `prefers-reduced-motion` are decided by the motion layer, not here: every
 * animation goes through `spring()`, which asks the guard itself. The one gate this
 * module owns is the donor's own choreography policy — micro-interactions are the
 * `standard`/`ultra` feel, so `off` and `subtle` arm nothing at all.
 */

import { spring, type MotionHandle, type MotionKeyframes, type MotionTarget, type SpringAnimationOptions } from './animate'
import { effectiveMotionTier } from './reduced-motion'
import type { MotionTier } from './motion-tier'

/**
 * The donor's `HOST_SEL`, verbatim. `[data-icon-host]` is the explicit marker for a
 * custom control that is not a button but still wants the press.
 */
export const MICRO_HOST_SELECTOR = 'button, a, [role="button"], summary, [data-icon-host]'

/** The donor's icon marker, plus the v3 name it is spelled with here. */
export const MICRO_ICON_SELECTOR = '[data-anim-icon], [data-anim-icon-style]'

/** Set on a host (or any ancestor of the event target) to switch its press spring off. */
export const NO_PRESS_ATTR = 'data-no-press-spring'

/**
 * The donor's press physics. Presses run stiffer than layout springs (520 against
 * 260–440): the travel is 3%, so the response has to be immediate to read at all.
 */
export const BUTTON_PRESS_PHYSICS = Object.freeze({ stiffness: 520, damping: 30, mass: 0.72 })
export const ICON_PRESS_PHYSICS = Object.freeze({ stiffness: 520, damping: 28, mass: 0.7 })

/** The donor's fallback hover step, used when no icon registry describes the glyph. */
export const ICON_HOVER_PHYSICS = Object.freeze({ stiffness: 420, damping: 22, mass: 0.85 })

/** An icon is drawn in a 24px view box, so its centre is `12px 12px`. */
export const ICON_TRANSFORM_BOX = 'view-box'
export const ICON_TRANSFORM_ORIGIN = '12px 12px'

export const BUTTON_PRESS_SCALE = 0.965
export const ICON_PRESS_SCALE = 0.9
export const ICON_HOVER_SCALE = 1.12

/** One hover spring per host per this window — the donor's 150ms. */
export const HOVER_COOLDOWN_MS = 150

/**
 * A host whose rect is bigger than this is a surface, not a control: squashing a
 * composer card or a conversation row by 3% reads as a layout bug, not as feedback.
 * The donor's numbers.
 */
export const MAX_PRESS_WIDTH = 420
export const MAX_PRESS_HEIGHT = 96

/**
 * The bits of an element this module reads — narrow on purpose, so the resolver
 * functions are unit-testable in vitest's node environment (the same injected-seam
 * style as `reduced-motion.ts`).
 */
export interface PressNode {
  tagName?: string
  disabled?: boolean
  isContentEditable?: boolean
  style?: { transform?: string }
  getAttribute?(name: string): string | null
  hasAttribute?(name: string): boolean
  matches?(selector: string): boolean
  contains?(other: unknown): boolean
  parentElement?: PressNode | null
  querySelector?(selectors: string): PressNode | null
  getBoundingClientRect?(): { width: number; height: number }
}

/** What a press resolves to: the host to squash, its glyph to squash a little deeper. */
export interface PressTarget {
  host: PressNode | null
  icon: PressNode | null
}

export interface MicroInteractionOptions {
  /** Force the tier (tests, and a surface with its own contract). */
  tier?: MotionTier
  /** Force the reduced-motion veto (tests) — `spring()` then collapses to `off`. */
  reducedMotion?: boolean
  /** Injectable animator: defaults to `spring` (tests record the call instead). */
  animate?: typeof spring
  /** The hover cooldown, in ms — clamped to the donor's 40–1000. */
  hoverCooldownMs?: number
  /** The clock behind the cooldown (tests). */
  now?: () => number
}

/** The pointer/focus fields the handlers read — `Event` does not declare them. */
interface MicroInputEvent extends Event {
  button?: number
  relatedTarget?: EventTarget | null
}

/** The listener surface `bindMicroInteractions` needs — `document` satisfies it. */
export interface MicroEventRoot {
  addEventListener(type: string, listener: EventListener, options?: AddEventListenerOptions | boolean): void
  removeEventListener(type: string, listener: EventListener): void
}

export interface MicroInteractionBinding {
  root: MicroEventRoot | null
  unbind(): void
}

function readAttribute(node: PressNode, name: string): string | null {
  try {
    return node.getAttribute ? node.getAttribute(name) : null
  } catch {
    return null
  }
}

/** Attribute PRESENCE is the opt-out (the donor's `getAttribute(...) !== null`). */
function hasAttribute(node: PressNode, name: string): boolean {
  try {
    if (node.hasAttribute) return node.hasAttribute(name)
    return readAttribute(node, name) !== null
  } catch {
    return false
  }
}

function tagOf(node: PressNode): string {
  return (node.tagName ?? '').toUpperCase()
}

/** Inputs, textareas, selects and anything contenteditable/textbox-ish. */
export function isEditableTarget(node: PressNode | null | undefined): boolean {
  if (!node) return false
  const tag = tagOf(node)
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || node.isContentEditable) return true
  const editable = readAttribute(node, 'contenteditable')
  return (
    editable === '' ||
    editable === 'true' ||
    editable === 'plaintext-only' ||
    readAttribute(node, 'role') === 'textbox'
  )
}

export function isDisabledHost(node: PressNode | null | undefined): boolean {
  if (!node) return true
  return Boolean(node.disabled) || hasAttribute(node, 'disabled') || readAttribute(node, 'aria-disabled') === 'true'
}

/** The donor's press hosts: a real `<button>`, or anything claiming `role="button"`. */
export function isPressHost(node: PressNode | null | undefined): boolean {
  if (!node) return false
  return tagOf(node) === 'BUTTON' || readAttribute(node, 'role') === 'button'
}

/** Any element the donor's `HOST_SEL` matches — the icon's `hostEl`. */
export function isMicroHost(node: PressNode | null | undefined): boolean {
  if (!node) return false
  const tag = tagOf(node)
  return (
    isPressHost(node) ||
    tag === 'A' ||
    tag === 'SUMMARY' ||
    hasAttribute(node, 'data-icon-host')
  )
}

function query(node: PressNode, selectors: string): PressNode | null {
  try {
    return node.querySelector ? node.querySelector(selectors) : null
  } catch {
    return null
  }
}

/** A control that contains a text field is a composer, not a press target. */
function containsTextEntry(node: PressNode): boolean {
  return query(node, 'textarea, [contenteditable="true"], [role="textbox"]') !== null
}

/** Big enough to be a surface (the donor's 420×96 ceiling). */
function isOversizedHost(node: PressNode): boolean {
  if (typeof node.getBoundingClientRect !== 'function') return false
  try {
    const rect = node.getBoundingClientRect()
    return Boolean(rect) && (rect.width > MAX_PRESS_WIDTH || rect.height > MAX_PRESS_HEIGHT)
  } catch {
    return false
  }
}

/**
 * Walk up from the event target to the host a press should squash — the donor's
 * `findPressBtn`. The walk CONTINUES past the first host so that an opt-out or an
 * editable ancestor cancels the press (a button inside a composer must stay still).
 */
export function resolvePressHost(target: PressNode | null | undefined): PressNode | null {
  let cursor: PressNode | null = target ?? null
  let host: PressNode | null = null
  while (cursor) {
    if (isEditableTarget(cursor) || hasAttribute(cursor, NO_PRESS_ATTR)) return null
    if (!host && isPressHost(cursor)) {
      if (isDisabledHost(cursor) || containsTextEntry(cursor) || isOversizedHost(cursor)) return null
      host = cursor
    }
    cursor = cursor.parentElement ?? null
  }
  return host
}

/** The nearest element the donor's `HOST_SEL` matches, this one included. */
export function nearestMicroHost(target: PressNode | null | undefined): PressNode | null {
  let cursor: PressNode | null = target ?? null
  while (cursor) {
    if (isMicroHost(cursor)) return cursor
    cursor = cursor.parentElement ?? null
  }
  return null
}

/** The glyph inside a host: its marked icon, else its `<svg>`. */
export function resolveIcon(host: PressNode | null | undefined): PressNode | null {
  if (!host) return null
  if (tagOf(host) === 'SVG' || readAttribute(host, 'data-anim-icon') !== null) return host
  if (readAttribute(host, 'data-anim-icon-style') !== null) return host
  const marked = query(host, MICRO_ICON_SELECTOR)
  if (marked) return marked
  return query(host, 'svg')
}

/** True when the event target sits inside an opt-out or an editable region. */
export function isOptedOut(target: PressNode | null | undefined): boolean {
  let cursor: PressNode | null = target ?? null
  while (cursor) {
    if (isEditableTarget(cursor) || hasAttribute(cursor, NO_PRESS_ATTR)) return true
    cursor = cursor.parentElement ?? null
  }
  return false
}

/** What a `pointerdown` should animate: the host, its glyph, or both. */
export function resolvePressTarget(target: PressNode | null | undefined): PressTarget | null {
  if (!target || isOptedOut(target)) return null
  const host = resolvePressHost(target)
  const icon = resolveIcon(nearestMicroHost(target))
  if (!host && !icon) return null
  return { host, icon }
}

/** What a hover (pointer or focus) should animate: the glyph of the nearest host. */
export function resolveHoverIcon(target: PressNode | null | undefined): PressNode | null {
  if (!target || isOptedOut(target)) return null
  const host = nearestMicroHost(target)
  if (!host || isDisabledHost(host)) return null
  return resolveIcon(host)
}

function iconFrame(scale: number): Keyframe {
  return {
    transform: `scale(${scale})`,
    transformBox: ICON_TRANSFORM_BOX,
    transformOrigin: ICON_TRANSFORM_ORIGIN,
  }
}

/** The donor's glyph press: down to 0.9 and back, about the icon's own centre. */
export function iconPressKeyframes(): MotionKeyframes {
  return [iconFrame(1), iconFrame(ICON_PRESS_SCALE), iconFrame(1)]
}

/** The donor's hover step: a 1.12 breath, not a press. */
export function iconHoverKeyframes(): MotionKeyframes {
  return [iconFrame(1), iconFrame(ICON_HOVER_SCALE), iconFrame(1)]
}

/**
 * The donor's keyframe choice for a host press. A host that already carries its own
 * layout transform (a translate, a rotate — not a bare `scale()`) gets the independent
 * `scale` property instead, so the press composes with that transform instead of
 * replacing it.
 */
export function buttonPressKeyframes(existingTransform = ''): MotionKeyframes {
  const transform = existingTransform.trim()
  const composes = transform !== '' && transform !== 'none' && !/^scale\([^)]+\)$/.test(transform)
  return composes
    ? [{ scale: 1 }, { scale: BUTTON_PRESS_SCALE }, { scale: 1 }]
    : [
        { transform: 'scale(1)' },
        { transform: `scale(${BUTTON_PRESS_SCALE})` },
        { transform: 'scale(1)' },
      ]
}

function hostTransform(node: PressNode): string {
  try {
    return typeof node.style?.transform === 'string' ? node.style.transform : ''
  } catch {
    return ''
  }
}

/** The tier the choreography runs at: micro-interactions are a standard/ultra feel. */
function isChoreographyTier(tier: MotionTier): boolean {
  return tier === 'standard' || tier === 'ultra'
}

const ROOTS = new WeakMap<MicroEventRoot, MicroInteractionBinding>()

/**
 * Install the delegated micro-interaction listeners on `root` (the document, at boot).
 *
 * Bound once per root: a second call returns the existing binding, so a hot reload
 * cannot stack listeners. Returns `{ root, unbind }`; `unbind` is what a teardown (or a
 * test) calls.
 */
export function bindMicroInteractions(
  root: MicroEventRoot | null | undefined,
  options: MicroInteractionOptions = {},
): MicroInteractionBinding {
  const fallback: MicroInteractionBinding = { root: root ?? null, unbind() {} }
  if (!root) return fallback
  const existing = ROOTS.get(root)
  if (existing) return existing

  const animate = options.animate ?? spring
  const animateTarget = (element: PressNode, keyframes: MotionKeyframes, springOptions: SpringAnimationOptions): MotionHandle =>
    // The seam is deliberately narrower than `Element`; Web Animations takes any element.
    animate(element as unknown as MotionTarget, keyframes, springOptions)
  const cooldownMs = Math.min(1000, Math.max(40, options.hoverCooldownMs ?? HOVER_COOLDOWN_MS))
  const now = options.now ?? (() => Date.now())
  const lastHover = new WeakMap<PressNode, number>()
  /** Hosts already known to hold no glyph — the donor's `NO_ICON_NEG`. */
  const iconless = new WeakSet<PressNode>()

  const springOptions = (): SpringAnimationOptions => ({
    tier: options.tier,
    reducedMotion: options.reducedMotion,
  })

  const tierNow = (): MotionTier => options.tier ?? effectiveMotionTier()

  function gate(host: PressNode): boolean {
    const stamp = now()
    const previous = lastHover.get(host) ?? 0
    if (stamp - previous < cooldownMs) return false
    lastHover.set(host, stamp)
    return true
  }

  /** The DOM event as the input fields this module reads; `Event` declares neither. */
  const inputOf = (event: Event): MicroInputEvent => event as MicroInputEvent
  /** The event target as a node — the seam is narrower than `EventTarget` on purpose. */
  const nodeOf = (target: EventTarget | null): PressNode | null => target as unknown as PressNode | null

  const onPointerDown: EventListener = (event) => {
    const input = inputOf(event)
    if (typeof input.button === 'number' && input.button !== 0) return
    if (!isChoreographyTier(tierNow())) return
    const resolved = resolvePressTarget(nodeOf(input.target))
    if (!resolved) return
    const shared = { ...springOptions(), slot: 'micro-press' }
    if (resolved.icon) {
      animateTarget(resolved.icon, iconPressKeyframes(), { ...ICON_PRESS_PHYSICS, ...shared })
    }
    if (resolved.host) {
      animateTarget(resolved.host, buttonPressKeyframes(hostTransform(resolved.host)), {
        ...BUTTON_PRESS_PHYSICS,
        ...shared,
      })
    }
  }

  const onPointerOver: EventListener = (event) => {
    if (!isChoreographyTier(tierNow())) return
    const input = inputOf(event)
    const target = nodeOf(input.target)
    if (!target) return
    if (iconless.has(target) && readAttribute(target, 'data-anim-icon') === null) return
    const icon = resolveHoverIcon(target)
    if (!icon) {
      iconless.add(target)
      return
    }
    const host = nearestMicroHost(target) ?? target
    if (input.relatedTarget && host.contains?.(input.relatedTarget)) return
    if (!gate(host)) return
    animateTarget(icon, iconHoverKeyframes(), { ...ICON_HOVER_PHYSICS, ...springOptions(), slot: 'micro-hover' })
  }

  const onFocusIn: EventListener = (event) => {
    if (!isChoreographyTier(tierNow())) return
    const target = nodeOf(inputOf(event).target)
    if (!target) return
    try {
      if (target.matches && !target.matches(':focus-visible')) return
    } catch {
      // A selector the engine cannot answer is not a reason to skip the focus spring.
    }
    const icon = resolveHoverIcon(target)
    if (!icon) return
    const host = nearestMicroHost(target) ?? target
    if (!gate(host)) return
    animateTarget(icon, iconHoverKeyframes(), { ...ICON_HOVER_PHYSICS, ...springOptions(), slot: 'micro-hover' })
  }

  const listenerOptions: AddEventListenerOptions = { passive: true }
  root.addEventListener('pointerdown', onPointerDown, listenerOptions)
  root.addEventListener('pointerover', onPointerOver, listenerOptions)
  root.addEventListener('focusin', onFocusIn, listenerOptions)

  const binding: MicroInteractionBinding = {
    root,
    unbind() {
      root.removeEventListener('pointerdown', onPointerDown)
      root.removeEventListener('pointerover', onPointerOver)
      root.removeEventListener('focusin', onFocusIn)
      ROOTS.delete(root)
    },
  }
  ROOTS.set(root, binding)
  return binding
}
