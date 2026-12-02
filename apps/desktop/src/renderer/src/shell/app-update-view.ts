/**
 * Pure view logic for the App-update affordance (#270): the chip is PASSIVE and
 * appears only once a downloaded Release is ready to install — checking,
 * downloading, and errors stay invisible (errors are main-log diagnostics; the
 * next periodic check retries). See CONTEXT.md "App update".
 *
 * The chip's two strings live here rather than in the component because both are
 * derived from the status alone. The v4 look pass gave the chip a two-line Prism
 * layout (a micro-capital state line above an action line), which is the only
 * reason the old single `Update ready · vX` label became a pair: the eyebrow says
 * what the band is about, the detail says what one click does and names the
 * Release when the feed carried one.
 */
import type { AppUpdateStatusEvent } from '../../../shared/ipc'

export interface UpdateReadyParts {
  /** The state line, rendered in the theme's micro-capital treatment. */
  eyebrow: string
  /** The action line: what a click does, naming the Release when known. */
  detail: string
}

/** The chip's two lines, or null when nothing should render. */
export function updateReadyParts(status: AppUpdateStatusEvent): UpdateReadyParts | null {
  if (status.phase !== 'ready') return null
  return {
    eyebrow: 'Update ready',
    detail: status.version ? `Restart to v${status.version}` : 'Restart to apply',
  }
}
