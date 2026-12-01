/**
 * Reduced-motion guard — the accessibility veto for the whole motion layer.
 *
 * Upstream: Obsidian Prism `src/runtime/reduced-motion-guard.js` (Issue #101 there),
 * GPL-3.0-only, (C) 2026 RMvdesi. Modified for Better-Vibe: UMD → typed ESM, the
 * donor's `data-ag-cs-*` host attributes become this app's `data-motion` /
 * `data-ignore-reduced-motion`, the global `__agPrismReducedMotion` hook is dropped, and
 * the `ag-prism-rm-change` DOM event is replaced with `subscribeReducedMotion` (a plain
 * listener set — React needs a subscription, not an event). See
 * docs/licenses/obsidian-prism/.
 *
 * Precedence, highest first (the donor's own order):
 *   1. `data-motion="off"` on the root — the user picked "no motion" in Settings;
 *   2. `data-ignore-reduced-motion="1"` — an explicit opt-out of the OS setting;
 *   3. `prefers-reduced-motion: reduce` from the OS.
 *
 * CSS handles the same veto on its own in `motion-tokens.css` (`@media` block + the
 * `:root[data-motion='off']` collapse), so a purely-CSS zone needs no JavaScript.
 * This module is for the JS side: every `spring()` call asks it before animating.
 */

import { getMotionTier, resolveMotionTier, type MotionTier } from './motion-tier'

/** The root attribute that says "no motion anywhere" (`data-motion="off"`). */
export const MOTION_ATTR = 'data-motion'

/** Opts out of the OS setting — set programmatically, no UI ships with it today. */
export const IGNORE_REDUCED_MOTION_ATTR = 'data-ignore-reduced-motion'

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/** The bits of `Element` the guard reads — injectable so tests need no DOM. */
export interface GuardElement {
  getAttribute?(name: string): string | null
  setAttribute?(name: string, value: string): void
  removeAttribute?(name: string): void
  dataset?: Record<string, unknown>
}

/** The bits of `Window`/`MediaQueryList` the guard reads. */
export interface GuardView {
  matchMedia?: (query: string) => { matches: boolean } | null
}

/** Where the guard looks — omit both to use the real document/window. */
export interface GuardEnv {
  root?: GuardElement | null
  view?: GuardView | null
}

const mediaCache = new WeakMap<GuardView, { matchMedia: NonNullable<GuardView['matchMedia']>; list: { matches: boolean } | null }>()

function resolveRoot(env?: GuardEnv): GuardElement | null {
  if (env && 'root' in env) return env.root ?? null
  if (typeof document === 'undefined') return null
  return document.documentElement as unknown as GuardElement
}

function resolveView(env?: GuardEnv): GuardView | null {
  if (env && 'view' in env) return env.view ?? null
  if (typeof window === 'undefined') return null
  return window as unknown as GuardView
}

function readRootAttr(element: GuardElement | null, attrName: string, datasetKey: string): string {
  if (!element) return ''
  try {
    if (typeof element.getAttribute === 'function') {
      const value = element.getAttribute(attrName)
      if (value !== null && value !== undefined) return String(value)
    }
    if (element.dataset && element.dataset[datasetKey] !== undefined) {
      return String(element.dataset[datasetKey])
    }
  } catch {
    // A hostile/absent root means "no attribute", never a thrown render.
  }
  return ''
}

/** True when the user picked the `off` tier (or a root says so some other way). */
export function isMotionLevelOff(env?: GuardEnv): boolean {
  return readRootAttr(resolveRoot(env), MOTION_ATTR, 'motion') === 'off'
}

export function isIgnoringReducedMotion(env?: GuardEnv): boolean {
  return readRootAttr(resolveRoot(env), IGNORE_REDUCED_MOTION_ATTR, 'ignoreReducedMotion') === '1'
}

/** The OS setting, cached per window (the donor's WeakMap) so renders stay cheap. */
export function querySystemReducedMotion(env?: GuardEnv): boolean {
  const view = resolveView(env)
  if (!view || typeof view.matchMedia !== 'function') return false
  try {
    const matchMedia = view.matchMedia
    const cached = mediaCache.get(view)
    if (cached && cached.matchMedia === matchMedia) return Boolean(cached.list?.matches)
    const list = matchMedia.call(view, REDUCED_MOTION_QUERY)
    mediaCache.set(view, { matchMedia, list })
    return Boolean(list?.matches)
  } catch {
    return false
  }
}

/**
 * The single question every animation asks: may I move?
 * `off` tier or the OS setting (unless explicitly ignored) says no.
 */
export function isReducedMotion(env?: GuardEnv): boolean {
  if (isMotionLevelOff(env)) return true
  if (isIgnoringReducedMotion(env)) return false
  return querySystemReducedMotion(env)
}

/**
 * The tier a consumer should animate at right now: the stored preference, downgraded to
 * `off` whenever reduced motion applies. This is what `spring()` and `stagger()` use.
 */
export function effectiveMotionTier(tier: MotionTier = getMotionTier()): MotionTier {
  return resolveMotionTier(tier, isReducedMotion())
}

const listeners = new Set<() => void>()
let watchArmed = false

function notify(): void {
  for (const listener of listeners) listener()
}

/** Re-read the OS setting live: the guard must follow a mid-session change. */
function watchSystemSetting(): void {
  if (watchArmed) return
  const view = resolveView()
  const list = view && typeof view.matchMedia === 'function' ? view.matchMedia(REDUCED_MOTION_QUERY) : null
  const target = list as unknown as { addEventListener?: (type: string, cb: () => void) => void }
  if (!target || typeof target.addEventListener !== 'function') return
  watchArmed = true
  target.addEventListener('change', notify)
}

/**
 * Observe the guard's answer (the donor's `ag-prism-rm-change` event, as a subscription).
 * Returns the teardown. Safe with no DOM: listeners still fire from `notifyGuardChange`.
 */
export function subscribeReducedMotion(listener: () => void): () => void {
  listeners.add(listener)
  watchSystemSetting()
  return () => {
    listeners.delete(listener)
  }
}

/** Re-broadcast the guard's answer — used after an override change and by tests. */
export function notifyGuardChange(): void {
  notify()
}

/**
 * Set or clear the "ignore the OS setting" opt-out. Returns the flag as it now stands.
 * Clearing matters as much as setting: the donor removes the attribute AND the dataset
 * key so a stale attribute can never keep motion suppressed.
 */
export function applyIgnoreReducedMotion(flag: boolean, env?: GuardEnv): boolean {
  const element = resolveRoot(env)
  let changed = false
  if (element) {
    const previous = isIgnoringReducedMotion(env)
    try {
      if (flag && !previous) {
        if (typeof element.setAttribute === 'function') element.setAttribute(IGNORE_REDUCED_MOTION_ATTR, '1')
        else if (element.dataset) element.dataset.ignoreReducedMotion = '1'
        changed = true
      } else if (!flag && previous) {
        if (typeof element.removeAttribute === 'function') element.removeAttribute(IGNORE_REDUCED_MOTION_ATTR)
        if (element.dataset && 'ignoreReducedMotion' in element.dataset) delete element.dataset.ignoreReducedMotion
        changed = true
      }
    } catch {
      // Best-effort: a locked-down root must not break a settings toggle.
    }
  }
  if (changed) notify()
  return flag
}

/** Remove the opt-out attribute — call on teardown so no stale override survives. */
export function disposeReducedMotionOverride(env?: GuardEnv): void {
  const element = resolveRoot(env)
  if (!element) return
  try {
    if (typeof element.removeAttribute === 'function') element.removeAttribute(IGNORE_REDUCED_MOTION_ATTR)
    if (element.dataset && 'ignoreReducedMotion' in element.dataset) delete element.dataset.ignoreReducedMotion
  } catch {
    // Nothing to restore.
  }
}
