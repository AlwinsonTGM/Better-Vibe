import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react'
import { subscribeMotionTier, getMotionTier, type MotionTier } from './motion-tier'
import { effectiveMotionTier, subscribeReducedMotion } from './reduced-motion'
import { staggerRowsIn } from './stagger-group'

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

/**
 * Cascade the rows of a panel that is arriving — put the returned ref on the rows'
 * container and mark the rows `data-motion-row` (`stagger-group.ts`). Runs when `open`
 * flips true, i.e. after the popup has mounted, and cancels the group when it closes or
 * the component unmounts.
 *
 * The panel's own `.bv-panel-enter` arrival is the surface; this is the rows inside it.
 * A container with no rows yet is a no-op, so a surface that mounts its list later simply
 * arrives without a cascade instead of throwing.
 */
export function useGroupEntrance(open: boolean): RefObject<HTMLDivElement | null> {
  const container = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!open) return
    const handle = staggerRowsIn(container.current)
    return () => handle?.cancelAll()
  }, [open])
  return container
}

function subscribeMotionLayer(listener: () => void): () => void {
  const stopTier = subscribeMotionTier(listener)
  const stopReducedMotion = subscribeReducedMotion(listener)
  return () => {
    stopTier()
    stopReducedMotion()
  }
}
