import { useEffect, useState, type JSX } from 'react'
import { RefreshCw } from 'lucide-react'
import type { AppUpdateStatusEvent } from '../../../shared/ipc'
import { updateReadyParts } from './app-update-view'
import { cn } from '../lib/utils'
import { Button } from '../ui/button'

/**
 * The passive App-update affordance (#270, ADR-0018): a quiet full-width chip in
 * the sidebar's pinned bottom band, rendered ONLY once a downloaded Release is
 * ready (`updateReadyParts`). Clicking restarts into the new version; ignoring it
 * installs on normal quit — main never force-restarts. Self-contained: seeds from
 * `getAppUpdateStatus` (a window that mounts mid-cycle) and follows the
 * `app-update:status` stream, so Shell passes nothing in.
 *
 * Prism (V4): it is a raised FACET, built only from the theme's tokens so the six
 * quadrants and both light modes carry it unchanged —
 *
 * - `--bv-surface-1` + the alpha `--border` give the donor's quiet raised tone
 *   against `--bv-sidebar` (a step up in every quadrant, a white card in light);
 * - `--bv-specular-color` is the 1px lit top edge, the same key light the glass
 *   primitives draw, minus their backdrop blur — nothing floats over this band, so
 *   a blur would only cost a composite;
 * - the hover pair moves the facet to `--bv-primary-soft` / `--bv-primary-border`
 *   (the status pill's lit tint), on the donor's `--bv-dur-2` / `--bv-ease-standard`
 *   state transition;
 * - layout mirrors the account row below it: a leading badge, then a micro-capital
 *   state line over an action line.
 *
 * The press spring is not its own: `motion/micro-interactions` binds every
 * `button`, so the chip inherits the v3 tier and the reduced-motion veto as a
 * host. Flow is untouched — click → `appUpdateRestart` → `quitAndInstall`.
 */
export function UpdateReadyChip(): JSX.Element | null {
  const [status, setStatus] = useState<AppUpdateStatusEvent | null>(null)

  useEffect(() => {
    let mounted = true
    void window.api.getAppUpdateStatus().then((seed) => {
      // The stream may have delivered a fresher status while the seed was in
      // flight; never let the seed clobber it.
      if (mounted) setStatus((live) => live ?? seed)
    })
    const unsubscribe = window.api.onAppUpdateStatus((event) => setStatus(event))
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  const parts = status ? updateReadyParts(status) : null
  if (parts === null) return null
  return (
    <Button
      variant="ghost"
      size="xs"
      data-prism-update-chip
      className={cn(
        'group h-auto w-full flex-none items-center justify-start gap-2.5 px-2.5 py-2 text-left',
        // The v4 chip earned a Prism surface; the glass wave gives it the
        // material instead — the tint, rim and hover come from glisse through
        // the --lg-* bridge, which itself follows the active quadrant, so the
        // chip still holds its look across all six palettes + light.
        'rounded-[var(--bv-v2-r-md)]',
      )}
      onClick={() => window.api.appUpdateRestart()}
      title="Restart to apply the update (it also installs on quit)"
    >
      <span
        aria-hidden
        className="flex size-7 flex-none items-center justify-center rounded-[var(--bv-v2-r-xs)] border border-[var(--bv-primary-border)] bg-[var(--bv-primary-soft)]"
      >
        <RefreshCw className="size-3.5 text-primary" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[9px] font-semibold uppercase tracking-[var(--bv-track-micro)] text-muted-foreground">
          {parts.eyebrow}
        </span>
        <span className="truncate text-[12px] font-medium text-foreground">{parts.detail}</span>
      </span>
    </Button>
  )
}
