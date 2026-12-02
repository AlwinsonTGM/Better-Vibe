import type { JSX } from 'react'
import { cn } from '../lib/utils'
// Through the barrel on purpose: the tokens ride along and the stored tier arms itself,
// so opening Settings is enough to make the guards real without touching main.tsx.
import {
  MOTION_TIER_OPTIONS,
  motionTierOption,
  setMotionTier,
  useEffectiveMotionTier,
  useMotionTier,
} from './index'

/**
 * Settings > Motion: the Prism motion tier (off | subtle | standard | ultra).
 *
 * Four tiers, one persisted choice — see `motion/README.md`. `Standard` is the default and
 * the tier the app is designed at. The control also reports when the OS asks for reduced
 * motion, because in that state the buttons still store a preference but nothing moves:
 * saying so is the difference between "broken" and "respected".
 *
 * This file is the zone's only shared-surface touch: `settings/SettingsView.tsx` mounts
 * `MotionControl`, exactly as it mounts `theme/PaletteControl`.
 */
export function MotionControl(): JSX.Element {
  const tier = useMotionTier()
  // The veto is reactive: the caption must appear when the OS setting flips mid-session.
  const reduced = useEffectiveMotionTier() === 'off' && tier !== 'off'
  const option = motionTierOption(tier)

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Motion">
        {MOTION_TIER_OPTIONS.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            onClick={() => setMotionTier(window.localStorage, candidate.id)}
            aria-pressed={tier === candidate.id}
            title={candidate.description}
            className={cn(
              'px-2.5 py-1 text-[13px] transition-colors',
              tier === candidate.id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-primary',
            )}
          >
            {candidate.label}
          </button>
        ))}
      </div>
      <p className="text-[12px] text-muted-foreground">
        <span className="font-medium text-foreground">{option.description}</span> — {option.detail}
      </p>
      {reduced ? (
        <p className="text-[12px] text-muted-foreground" role="status">
          Your system asks for reduced motion, so animations stay off whatever is selected here.
        </p>
      ) : null}
      {/* Visible §7(b) attribution: the springs are Obsidian Prism's. Notices:
          THIRD_PARTY_NOTICES.md + docs/licenses/obsidian-prism/. */}
      <p className="text-[11px] text-muted-foreground/80">
        Springs adapted from Obsidian Prism by RMvdesi (GPL-3.0-only; modified).
      </p>
    </div>
  )
}
