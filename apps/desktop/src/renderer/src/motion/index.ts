/**
 * `motion/` — the app-wide Prism motion layer (V3). Consume everything from here:
 *
 *   import { getSpringEase, spring, stagger, useEffectiveMotionTier } from '../motion'
 *
 * The design tokens come along with this import (`motion-tokens.css`), so a zone never has
 * to touch `styles.css` to animate. Importing this module also paints the stored tier onto
 * the document root as a side effect, so `main.tsx` imports it once at boot (V7) and every
 * surface has the tokens and the tier from the first render on. `main.tsx` also arms the
 * delegated press/hover springs (`bindMicroInteractions`) there — one set of listeners for
 * every control in the app, which is why no component carries a press handler.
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

export { useEffectiveMotionTier, useGroupEntrance, useMotionTier } from './use-motion'

export {
  GROUP_RISE_PX,
  GROUP_ROW_ATTRIBUTE,
  GROUP_SPRING,
  GROUP_STAGGER_MS,
  MAX_GROUP_STAGGER_MS,
  SUBTLE_GROUP_STAGGER_MS,
  clampStaggerMs,
  groupEntranceKeyframes,
  staggerGroup,
  staggerRowsIn,
} from './stagger-group'

export type { GroupStaggerOptions } from './stagger-group'

export {
  BUTTON_PRESS_PHYSICS,
  BUTTON_PRESS_SCALE,
  HOVER_COOLDOWN_MS,
  ICON_HOVER_PHYSICS,
  ICON_HOVER_SCALE,
  ICON_PRESS_PHYSICS,
  ICON_PRESS_SCALE,
  ICON_TRANSFORM_BOX,
  ICON_TRANSFORM_ORIGIN,
  MAX_PRESS_HEIGHT,
  MAX_PRESS_WIDTH,
  MICRO_ICON_SELECTOR,
  NO_PRESS_ATTR,
  bindMicroInteractions,
  isEditableTarget,
  isMicroHost,
  isOptedOut,
  isPressHost,
  nearestMicroHost,
  resolveHoverIcon,
  resolveIcon,
  resolvePressHost,
  resolvePressTarget,
} from './micro-interactions'

export type {
  MicroEventRoot,
  MicroInteractionBinding,
  MicroInteractionOptions,
  PressNode,
  PressTarget,
} from './micro-interactions'

/** Arm the tier as soon as any zone imports the motion layer (renderer only). */
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  startMotionSync(window.localStorage)
}
