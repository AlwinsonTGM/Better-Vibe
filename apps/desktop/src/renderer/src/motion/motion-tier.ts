/**
 * Motion tier: how much motion the app is allowed to perform, and the live state that
 * broadcasts a change.
 *
 * The donor (`motion-engine.js`) has four tiers and treats `off` as a hard stop at every
 * entry point. This module owns the CHOICE (persisted, renderer-only display state like
 * the palette family) and writes it onto the document root as `data-motion`, which is what
 * `motion-tokens.css` uses to collapse every CSS transition/animation to nothing.
 *
 * Tier meanings, as the donor's call sites use them:
 *   - `off`      no animation at all — final styles are committed instantly;
 *   - `subtle`   short, linear-ish, one hop: 120ms `ease-out`, first/last keyframe only,
 *                stagger caps at 16ms a step and 96ms total;
 *   - `standard` the tier the app ships with: full springs everywhere;
 *   - `ultra`    same spring path as `standard` (the donor also branches on `subtle` only);
 *                a component that wants extra ceremony at `ultra` opts in at its call site.
 *
 * `prefers-reduced-motion` outranks the stored tier everywhere (see `reduced-motion.ts`);
 * the tier is the user's preference, the media query is their accessibility setting.
 */

export const MOTION_TIERS = ['off', 'subtle', 'standard', 'ultra'] as const

export type MotionTier = (typeof MOTION_TIERS)[number]

export const DEFAULT_MOTION_TIER: MotionTier = 'standard'

/** The single localStorage key holding the chosen tier. */
export const MOTION_STORAGE_KEY = 'better-vibe:prism-motion:v1'

/** `document.documentElement.dataset.motion` — what `motion-tokens.css` keys off. */
export const MOTION_DATASET_KEY = 'motion'

/** The slice of the Web Storage API we depend on — `window.localStorage` satisfies it. */
export interface MotionStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** The bit of a document root this module writes — injectable so tests need no DOM. */
export interface MotionRoot {
  dataset: { motion?: string }
}

/** One tier, as the settings control renders it. */
export interface MotionTierOption {
  id: MotionTier
  label: string
  /** One line on what the tier feels like. */
  description: string
  /** What CSS/JS motion does at this tier, for the settings caption. */
  detail: string
}

export const MOTION_TIER_OPTIONS: readonly MotionTierOption[] = [
  {
    id: 'off',
    label: 'Off',
    description: 'No motion.',
    detail: 'Every transition and spring is committed instantly.',
  },
  {
    id: 'subtle',
    label: 'Subtle',
    description: 'Barely there.',
    detail: '120ms ease-out, no overshoot, staggered groups capped tightly.',
  },
  {
    id: 'standard',
    label: 'Standard',
    description: 'Prism springs.',
    detail: 'Damped springs on menus, chips, panels and indicators.',
  },
  {
    id: 'ultra',
    label: 'Ultra',
    description: 'Full ceremony.',
    detail: 'Same springs; components that opt in add press and hover choreography.',
  },
] as const

export function isMotionTier(value: unknown): value is MotionTier {
  return typeof value === 'string' && (MOTION_TIERS as readonly string[]).includes(value)
}

export function motionTierOption(tier: MotionTier): MotionTierOption {
  const option = MOTION_TIER_OPTIONS.find((candidate) => candidate.id === tier)
  // MOTION_TIERS and MOTION_TIER_OPTIONS are declared together; this keeps the type total.
  return option ?? (MOTION_TIER_OPTIONS[2] as MotionTierOption)
}

/** A stored value is a tier only when it is exactly one of the four ids. */
export function parseMotionTier(raw: string | null): MotionTier {
  return isMotionTier(raw) ? raw : DEFAULT_MOTION_TIER
}

/** Read the persisted tier, defaulting on an absent/tampered/unavailable store. */
export function readMotionTier(storage: MotionStorage): MotionTier {
  try {
    return parseMotionTier(storage.getItem(MOTION_STORAGE_KEY))
  } catch (error) {
    console.error('[motion] failed to read tier:', error)
    return DEFAULT_MOTION_TIER
  }
}

/** Persist the tier; best-effort so a storage failure never blocks a live switch. */
export function writeMotionTier(storage: MotionStorage, tier: MotionTier): void {
  try {
    storage.setItem(MOTION_STORAGE_KEY, tier)
  } catch (error) {
    console.error('[motion] failed to persist tier:', error)
  }
}

/*
 * There is deliberately no `isMotionEnabled(tier)` here: a bare `tier !== 'off'`
 * answers "yes" while `prefers-reduced-motion` applies, which is exactly the lie the
 * guard exists to prevent. Ask `reduced-motion.ts` instead — `effectiveMotionTier()`
 * resolves the tier AND the guard, so `effectiveMotionTier() !== 'off'` is the honest
 * predicate and it lives where the precedence does.
 */

/**
 * Reduced motion outranks the stored preference: `prefers-reduced-motion` (or the
 * donor-style ignore-free path) resolves to `off` whatever the user picked.
 */
export function resolveMotionTier(tier: MotionTier, reduced: boolean): MotionTier {
  return reduced ? 'off' : tier
}

let currentTier: MotionTier = DEFAULT_MOTION_TIER
const listeners = new Set<() => void>()

export function getMotionTier(): MotionTier {
  return currentTier
}

export function subscribeMotionTier(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function emit(): void {
  for (const listener of listeners) listener()
}

/**
 * Write the tier onto the document root. `off` is the load-bearing value: every
 * `:root[data-motion='off']` rule in `motion-tokens.css` collapses animation, and a
 * missing attribute simply means "standard", so the attribute is always written.
 */
export function applyMotionTier(root: MotionRoot, tier: MotionTier): void {
  root.dataset.motion = tier
}

/** Choose a tier: persist it, repaint the root, notify React — no restart needed. */
export function setMotionTier(storage: MotionStorage, tier: MotionTier): void {
  writeMotionTier(storage, tier)
  const root = documentRoot()
  if (root) applyMotionTier(root, tier)
  if (tier === currentTier) return
  currentTier = tier
  emit()
}

/** The document root when there is one — node test runs have none. */
function documentRoot(): MotionRoot | null {
  if (typeof document === 'undefined') return null
  return document.documentElement as unknown as MotionRoot
}

let armed = false

/**
 * Arm the motion layer: hydrate the tier from storage, paint the root, and keep it
 * painted on every later change. Returns the teardown (idempotent: a second arm is a
 * no-op until the first is torn down, so a hot reload cannot stack listeners).
 */
export function startMotionSync(storage: MotionStorage, root?: MotionRoot): () => void {
  if (armed) return () => {}
  const target = root ?? documentRoot()
  if (!target) return () => {}
  armed = true
  currentTier = readMotionTier(storage)
  applyMotionTier(target, currentTier)
  const unsubscribe = subscribeMotionTier(() => applyMotionTier(target, currentTier))
  return () => {
    armed = false
    unsubscribe()
  }
}
