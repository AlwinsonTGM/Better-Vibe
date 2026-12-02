import { describe, expect, it } from 'vitest'
import { spring, type MotionKeyframes, type MotionTarget, type SpringAnimationOptions } from './animate'
import {
  BUTTON_PRESS_PHYSICS,
  BUTTON_PRESS_SCALE,
  HOVER_COOLDOWN_MS,
  ICON_HOVER_PHYSICS,
  ICON_HOVER_SCALE,
  ICON_PRESS_PHYSICS,
  ICON_PRESS_SCALE,
  ICON_TRANSFORM_BOX,
  ICON_TRANSFORM_ORIGIN,
  NO_PRESS_ATTR,
  bindMicroInteractions,
  buttonPressKeyframes,
  iconPressKeyframes,
  isEditableTarget,
  resolveHoverIcon,
  resolvePressHost,
  resolvePressTarget,
  type PressNode,
} from './micro-interactions'

/**
 * The delegated micro-interaction springs. No DOM: a fake document records the three
 * listeners and hands them small fake events, and a fake animator records what each
 * press/hover asked `spring()` for. The last block runs the REAL `spring()` against a
 * stub element, which is the proof that the tier and the reduced-motion guard collapse
 * the choreography rather than this module re-deciding either.
 */

interface FakeEvent {
  target?: unknown
  relatedTarget?: unknown
  button?: number
}

interface FakeRoot {
  listeners: Map<string, EventListener>
  removed: string[]
  addEventListener(type: string, listener: EventListener): void
  removeEventListener(type: string, listener: EventListener): void
}

function fakeRoot(): FakeRoot {
  const listeners = new Map<string, EventListener>()
  const removed: string[] = []
  return {
    listeners,
    removed,
    addEventListener(type, listener) {
      listeners.set(type, listener)
    },
    removeEventListener(type) {
      removed.push(type)
      listeners.delete(type)
    },
  }
}

function fire(root: FakeRoot, type: string, event: FakeEvent = {}): void {
  root.listeners.get(type)?.(event as unknown as Event)
}

interface FakeNode extends PressNode {
  tagName: string
  attributes: Map<string, string>
  parentElement: PressNode | null
  children: FakeNode[]
}

function node(
  tagName: string,
  options: {
    attributes?: Record<string, string>
    parent?: FakeNode | null
    children?: FakeNode[]
    size?: { width: number; height: number }
    disabled?: boolean
    transform?: string
  } = {},
): FakeNode {
  const attributes = new Map(Object.entries(options.attributes ?? {}))
  const children = options.children ?? []
  const fake: FakeNode = {
    tagName,
    attributes,
    parentElement: options.parent ?? null,
    children,
    disabled: options.disabled,
    style: { transform: options.transform },
    getAttribute: (name) => (attributes.has(name) ? (attributes.get(name) as string) : null),
    hasAttribute: (name) => attributes.has(name),
    querySelector: (selectors) => find(fake, selectors),
    getBoundingClientRect: () => options.size ?? { width: 24, height: 24 },
  }
  for (const child of children) child.parentElement = fake
  return fake
}

/** Enough of `querySelector` for the three selectors this module asks for. */
function find(root: FakeNode, selectors: string): PressNode | null {
  const tags = selectors.split(',').map((part) => part.trim())
  const walk = (candidate: FakeNode): PressNode | null => {
    for (const selector of tags) {
      if (matchesSelector(candidate, selector)) return candidate
    }
    for (const child of candidate.children) {
      const hit = walk(child)
      if (hit) return hit
    }
    return null
  }
  for (const child of root.children) {
    const hit = walk(child)
    if (hit) return hit
  }
  return null
}

function matchesSelector(candidate: FakeNode, selector: string): boolean {
  if (selector === 'svg') return candidate.tagName === 'svg'
  if (selector === 'textarea') return candidate.tagName === 'textarea'
  if (selector === '[data-anim-icon]') return candidate.attributes.has('data-anim-icon')
  if (selector === '[data-anim-icon-style]') return candidate.attributes.has('data-anim-icon-style')
  if (selector === '[role="textbox"]') return candidate.attributes.get('role') === 'textbox'
  if (selector === '[contenteditable="true"]') return candidate.attributes.get('contenteditable') === 'true'
  return false
}

interface Recorded {
  element: unknown
  keyframes: MotionKeyframes | null
  options: SpringAnimationOptions
}

/** An animator seam that records instead of animating. */
function recorder() {
  const calls: Recorded[] = []
  const animate = ((element: MotionTarget | null, keyframes: MotionKeyframes | null, options?: SpringAnimationOptions) => {
    calls.push({ element, keyframes, options: options ?? {} })
    return { animation: null, durationMs: 0, easing: 'linear', finished: Promise.resolve(), cancel() {} }
  }) as typeof spring
  return { calls, animate }
}

/** A keyboard/`<button><svg/></button>` fixture — the app's most common control. */
function iconButton(attributes: Record<string, string> = {}) {
  const button = node('button', { attributes, children: [node('svg')] })
  const svg = button.children[0] as FakeNode
  return { button, svg }
}

describe('press resolution', () => {
  it('finds the host from a deep child, and the host’s own svg as its glyph', () => {
    const { button, svg } = iconButton()
    const label = node('span', { parent: button })
    const target = resolvePressTarget(label)
    expect(target?.host).toBe(button)
    expect(target?.icon).toBe(svg)
  })

  it('presses a real button and a role-button, but not a plain div', () => {
    expect(resolvePressHost(node('button'))).toBeTruthy()
    expect(resolvePressHost(node('div', { attributes: { role: 'button' } }))).toBeTruthy()
    expect(resolvePressHost(node('div'))).toBeNull()
  })

  it('still springs the glyph of a host that is not a press host (a link, a summary)', () => {
    const link = node('a', { children: [node('svg')] })
    const resolved = resolvePressTarget(link)
    expect(resolved?.host).toBeNull()
    expect(resolved?.icon).toBe(link.children[0])
    const summary = node('summary', { children: [node('svg')] })
    expect(resolvePressTarget(summary)?.icon).toBe(summary.children[0])
  })

  it('prefers a marked icon over the first svg', () => {
    const marked = node('span', { attributes: { 'data-anim-icon-style': 'lucide' } })
    const button = node('button', { children: [node('svg'), marked] })
    expect(resolvePressTarget(button)?.icon).toBe(marked)
  })

  it('honours the opt-out attribute on the host and on any ancestor', () => {
    const host = node('button', { attributes: { [NO_PRESS_ATTR]: '' } })
    expect(resolvePressTarget(host)).toBeNull()
    const wrapper = node('div', { attributes: { [NO_PRESS_ATTR]: '1' } })
    const nested = node('button', { parent: wrapper, children: [node('svg')] })
    // An ancestor's opt-out cancels the whole press — host and glyph.
    expect(resolvePressTarget(nested)).toBeNull()
    expect(resolveHoverIcon(nested)).toBeNull()
  })

  it('excludes editable targets, their descendants and their ancestors’ hosts', () => {
    expect(isEditableTarget(node('input'))).toBe(true)
    expect(isEditableTarget(node('div', { attributes: { contenteditable: '' } }))).toBe(true)
    expect(isEditableTarget(node('div', { attributes: { role: 'textbox' } }))).toBe(true)
    expect(isEditableTarget(node('div'))).toBe(false)

    const editable = node('textarea')
    expect(resolvePressTarget(editable)).toBeNull()

    // A button wrapping a text field is a composer card, not a control.
    const composer = node('button', { children: [node('textarea')] })
    expect(resolvePressHost(composer)).toBeNull()
  })

  it('skips disabled hosts and oversized surfaces', () => {
    expect(resolvePressHost(node('button', { disabled: true }))).toBeNull()
    expect(resolvePressHost(node('button', { attributes: { 'aria-disabled': 'true' } }))).toBeNull()
    expect(resolvePressHost(node('button', { size: { width: 600, height: 40 } }))).toBeNull()
    expect(resolvePressHost(node('button', { size: { width: 120, height: 120 } }))).toBeNull()
    expect(resolvePressHost(node('button', { size: { width: 200, height: 40 } }))).toBeTruthy()
    // …but a big host still gives its glyph back to the hover path.
    expect(resolveHoverIcon(node('button', { size: { width: 600, height: 40 }, children: [node('svg')] }))).toBeTruthy()
  })
})

describe('press and hover physics', () => {
  it('uses the donor’s press parameter sets verbatim', () => {
    expect(BUTTON_PRESS_PHYSICS).toEqual({ stiffness: 520, damping: 30, mass: 0.72 })
    expect(ICON_PRESS_PHYSICS).toEqual({ stiffness: 520, damping: 28, mass: 0.7 })
    expect(BUTTON_PRESS_SCALE).toBe(0.965)
    expect(ICON_PRESS_SCALE).toBe(0.9)
    expect(ICON_HOVER_PHYSICS).toEqual({ stiffness: 420, damping: 22, mass: 0.85 })
    expect(ICON_HOVER_SCALE).toBe(1.12)
    expect(ICON_TRANSFORM_BOX).toBe('view-box')
    expect(ICON_TRANSFORM_ORIGIN).toBe('12px 12px')
    expect(HOVER_COOLDOWN_MS).toBe(150)
  })

  it('glides the glyph about its own 12px centre, in a view box', () => {
    const frames = iconPressKeyframes() as Keyframe[]
    expect(frames).toHaveLength(3)
    expect(frames[1]).toEqual({
      transform: `scale(${ICON_PRESS_SCALE})`,
      transformBox: 'view-box',
      transformOrigin: '12px 12px',
    })
    expect(frames[0]?.transform).toBe('scale(1)')
    expect(frames[2]?.transform).toBe('scale(1)')
  })

  it('composes with a host’s own transform instead of clobbering it', () => {
    const plain = buttonPressKeyframes() as Keyframe[]
    expect(plain[1]).toEqual({ transform: `scale(${BUTTON_PRESS_SCALE})` })
    const translated = buttonPressKeyframes('translateX(4px)') as Keyframe[]
    expect(translated[1]).toEqual({ scale: BUTTON_PRESS_SCALE })
    // A bare scale is the one the press may replace.
    const replacing = buttonPressKeyframes('scale(1.2)') as Keyframe[]
    expect(replacing[1]).toEqual({ transform: `scale(${BUTTON_PRESS_SCALE})` })
    const none = buttonPressKeyframes('none') as Keyframe[]
    expect(none[1]).toEqual({ transform: `scale(${BUTTON_PRESS_SCALE})` })
  })
})

describe('bindMicroInteractions()', () => {
  it('installs the three delegated listeners once per root and takes them back', () => {
    const root = fakeRoot()
    const binding = bindMicroInteractions(root, { animate: recorder().animate })
    expect([...root.listeners.keys()].sort()).toEqual(['focusin', 'pointerdown', 'pointerover'])
    // Bound once: a second call is the same binding, not a second set of listeners.
    expect(bindMicroInteractions(root, { animate: recorder().animate })).toBe(binding)
    binding.unbind()
    expect(root.removed.sort()).toEqual(['focusin', 'pointerdown', 'pointerover'])
    expect(root.listeners.size).toBe(0)
  })

  it('is a no-op without a root', () => {
    expect(() => bindMicroInteractions(null).unbind()).not.toThrow()
  })

  it('springs the host and its glyph on pointerdown, each in its own slot', () => {
    const root = fakeRoot()
    const { calls, animate } = recorder()
    bindMicroInteractions(root, { tier: 'standard', animate })
    const { button, svg } = iconButton()
    fire(root, 'pointerdown', { target: button, button: 0 })

    expect(calls).toHaveLength(2)
    const [iconCall, hostCall] = calls
    expect(iconCall?.element).toBe(svg)
    expect(iconCall?.options).toMatchObject({ ...ICON_PRESS_PHYSICS, slot: 'micro-press' })
    expect(hostCall?.element).toBe(button)
    expect(hostCall?.options).toMatchObject({ ...BUTTON_PRESS_PHYSICS, slot: 'micro-press' })
    expect(hostCall?.keyframes).toEqual(buttonPressKeyframes())
  })

  it('ignores non-primary buttons and opted-out or editable targets', () => {
    const root = fakeRoot()
    const { calls, animate } = recorder()
    bindMicroInteractions(root, { tier: 'standard', animate })
    const { button } = iconButton()
    fire(root, 'pointerdown', { target: button, button: 2 })
    fire(root, 'pointerdown', { target: iconButton({ [NO_PRESS_ATTR]: '' }).button, button: 0 })
    fire(root, 'pointerdown', { target: node('textarea'), button: 0 })
    expect(calls).toHaveLength(0)
  })

  it('at off and subtle nothing is armed at all (the donor’s choreography gate)', () => {
    for (const tier of ['off', 'subtle'] as const) {
      const root = fakeRoot()
      const { calls, animate } = recorder()
      bindMicroInteractions(root, { tier, animate })
      const { button } = iconButton()
      fire(root, 'pointerdown', { target: button, button: 0 })
      fire(root, 'pointerover', { target: button })
      fire(root, 'focusin', { target: button })
      expect(calls).toHaveLength(0)
      root.listeners.clear()
    }
  })

  it('hover springs the glyph once per cooldown window', () => {
    const root = fakeRoot()
    const { calls, animate } = recorder()
    let clock = 1_000
    bindMicroInteractions(root, { tier: 'standard', animate, now: () => clock })
    const { button, svg } = iconButton()

    fire(root, 'pointerover', { target: button })
    expect(calls).toHaveLength(1)
    expect(calls[0]?.element).toBe(svg)
    expect(calls[0]?.options).toMatchObject({ ...ICON_HOVER_PHYSICS, slot: 'micro-hover' })

    // Inside the window: nothing.
    clock += HOVER_COOLDOWN_MS - 1
    fire(root, 'pointerover', { target: button })
    expect(calls).toHaveLength(1)

    clock += 1
    fire(root, 'pointerover', { target: button })
    expect(calls).toHaveLength(2)
  })

  it('does not re-spring when the pointer only moves within the same host', () => {
    const root = fakeRoot()
    const { calls, animate } = recorder()
    let clock = 0
    bindMicroInteractions(root, { tier: 'standard', animate, now: () => clock })
    const { button } = iconButton()
    const inner = node('span', { parent: button })
    button.contains = (other) => other === inner
    clock += 1_000
    fire(root, 'pointerover', { target: inner, relatedTarget: inner })
    expect(calls).toHaveLength(0)
  })

  it('remembers hosts that hold no glyph and stops looking them up', () => {
    const root = fakeRoot()
    const { calls, animate } = recorder()
    bindMicroInteractions(root, { tier: 'standard', animate })
    const plainText = node('button', { children: [node('span')] })
    let lookups = 0
    plainText.querySelector = (selectors) => {
      lookups += 1
      return find(plainText, selectors)
    }
    fire(root, 'pointerover', { target: plainText })
    fire(root, 'pointerover', { target: plainText })
    expect(calls).toHaveLength(0)
    expect(lookups).toBe(2) // one marker probe + one svg probe on the first pass only
  })

  it('focus springs only for :focus-visible', () => {
    const root = fakeRoot()
    const { calls, animate } = recorder()
    bindMicroInteractions(root, { tier: 'standard', animate, now: () => 1_000 })
    const { button } = iconButton()
    button.matches = () => false
    fire(root, 'focusin', { target: button })
    expect(calls).toHaveLength(0)
    button.matches = (selector) => selector === ':focus-visible'
    fire(root, 'focusin', { target: button })
    expect(calls).toHaveLength(1)
  })
})

describe('the tier and prefers-reduced-motion collapse it', () => {
  /** A stub element whose `animate` records — the real `spring()` drives it. */
  function stubElement() {
    const started: KeyframeAnimationOptions[] = []
    const element = {
      style: {} as CSSStyleDeclaration,
      animate: (_keyframes: unknown, options: KeyframeAnimationOptions) => {
        started.push(options)
        return { cancel() {}, commitStyles() {}, finished: Promise.resolve() }
      },
    }
    return { element: element as unknown as MotionTarget, started }
  }

  it('reduced motion collapses a press to its resting frame, with no animation', () => {
    const root = fakeRoot()
    bindMicroInteractions(root, { tier: 'standard', reducedMotion: true })
    const { element, started } = stubElement()
    ;(element as unknown as { tagName: string }).tagName = 'BUTTON'
    const button = element as unknown as PressNode & { children?: unknown[] }
    button.querySelector = () => null
    button.getBoundingClientRect = () => ({ width: 40, height: 24 })
    fire(root, 'pointerdown', { target: button, button: 0 })
    expect(started).toHaveLength(0)
    expect(element.style.transform).toBe('scale(1)')
  })

  it('at standard the same press does animate, on the solved spring', () => {
    const root = fakeRoot()
    bindMicroInteractions(root, { tier: 'standard' })
    const { element, started } = stubElement()
    const button = element as unknown as PressNode
    ;(button as unknown as { tagName: string }).tagName = 'BUTTON'
    button.querySelector = () => null
    button.getBoundingClientRect = () => ({ width: 40, height: 24 })
    fire(root, 'pointerdown', { target: button, button: 0 })
    expect(started).toHaveLength(1)
    expect(started[0]?.easing).toContain('linear(0, ')
  })
})
