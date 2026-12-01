/**
 * `motion/` — the app-wide Prism motion layer (V3). Consume everything from here:
 *
 *   import { getSpringEase, spring, stagger, useEffectiveMotionTier } from '../motion'
 *
 * The design tokens come along with this import (`motion-tokens.css`), so a zone never has
 * to touch `styles.css` to animate. Importing this module also paints the stored tier onto
 * the document root as a side effect, so `main.tsx` imports it once at boot (V7) and every
 * surface has the tokens and the tier from the first render on.
 */

import './motion-tokens.css'
import { startMotionSync } from './motion-tier'

export {
  EASE_DOMINANT,
  EASE_SPRING,
  EASE_SPRING_FALLBACK,
  SUBTLE_DURATION_MS,
  SUBTLE_EASING,
  commitFinalStyles,
  getSpringEase,
  getSpringTiming,
  hasLinearEasing,
  spring,
  springTokens,
  stagger,
} from './animate'

export type {
  MotionHandle,
  MotionKeyframes,
  MotionTarget,
  SpringAnimationOptions,
  SpringTiming,
  StaggerHandle,
  StaggerOptions,
} from './animate'

export {
  SPRING_PRESETS,
  SPRING_PRESET_NAMES,
  clearSpringCache,
  isSpringPresetName,
  springLinear,
} from './springs'

export type { SolvedSpring, SpringPreset, SpringPresetName, SpringSolveOptions } from './springs'

export {
  DEFAULT_MOTION_TIER,
  MOTION_DATASET_KEY,
  MOTION_STORAGE_KEY,
  MOTION_TIERS,
  MOTION_TIER_OPTIONS,
  applyMotionTier,
  getMotionTier,
  isMotionTier,
  motionTierOption,
  parseMotionTier,
  readMotionTier,
  resolveMotionTier,
  setMotionTier,
  startMotionSync,
  subscribeMotionTier,
  writeMotionTier,
} from './motion-tier'

export type { MotionRoot, MotionStorage, MotionTier, MotionTierOption } from './motion-tier'

export {
  IGNORE_REDUCED_MOTION_ATTR,
  MOTION_ATTR,
  REDUCED_MOTION_QUERY,
  applyIgnoreReducedMotion,
  disposeReducedMotionOverride,
  effectiveMotionTier,
  isIgnoringReducedMotion,
  isMotionLevelOff,
  isReducedMotion,
  notifyGuardChange,
  querySystemReducedMotion,
  subscribeReducedMotion,
} from './reduced-motion'

export { useEffectiveMotionTier, useMotionTier } from './use-motion'

/** Arm the tier as soon as any zone imports the motion layer (renderer only). */
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  startMotionSync(window.localStorage)
}
