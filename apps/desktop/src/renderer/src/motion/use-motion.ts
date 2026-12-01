import { useSyncExternalStore } from 'react'
import { subscribeMotionTier, getMotionTier, type MotionTier } from './motion-tier'
import { effectiveMotionTier, subscribeReducedMotion } from './reduced-motion'

/**
 * React bindings for the motion layer. Kept apart from `motion-tier.ts` so the store and
 * the guard stay importable in a plain node test run (no React in the module graph).
 */

/** The stored preference — what Settings shows as selected. */
export function useMotionTier(): MotionTier {
  return useSyncExternalStore(subscribeMotionTier, getMotionTier)
}

/**
 * The tier motion actually runs at: the stored preference, or `off` when reduced motion
 * applies. Use this when a component needs to *render differently* at `off` (e.g. skip
 * mounting a canvas animation); use `spring()` when it just needs to animate.
 */
export function useEffectiveMotionTier(): MotionTier {
  return useSyncExternalStore(subscribeMotionLayer, effectiveMotionTier)
}

function subscribeMotionLayer(listener: () => void): () => void {
  const stopTier = subscribeMotionTier(listener)
  const stopReducedMotion = subscribeReducedMotion(listener)
  return () => {
    stopTier()
    stopReducedMotion()
  }
}
