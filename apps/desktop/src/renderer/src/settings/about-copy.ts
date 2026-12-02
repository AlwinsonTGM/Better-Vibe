import type { AppInfo } from '../../../shared/ipc'

/**
 * The copy for Settings > About (V4, issue #28), kept out of the component so the
 * strings a lawyer would read first are pinned by `about.test.ts` instead of living
 * inline in JSX where a redesign can quietly drop them.
 *
 * The legal ground is `docs/research/mistral-tos-api-compliance.md` §7: item 2 —
 * "put the disclaimer where the name is" (the app's About is one of the three named
 * places) — and the GPL-3.0 obligation behind shipping the licence inside the
 * artifacts.
 */

/** The licence the whole distributed work carries: the repo-root `LICENSE`. */
export const ABOUT_LICENSE = 'GPL-3.0'

/** Source of the work the GPL requires the recipient be able to reach. */
export const ABOUT_REPO_URL = 'https://github.com/AlwinsonTGM/Better-Vibe'

/** The same URL, minus the scheme — what the block actually shows. */
export const ABOUT_REPO_LABEL = 'github.com/AlwinsonTGM/Better-Vibe'

/** Research §7(2), verbatim: the trademark posture, where the product name is. */
export const ABOUT_DISCLAIMER =
  'Not affiliated with Mistral AI. "Mistral" and "Vibe" are trademarks of Mistral AI.'

/** Where the licence and the donor notices ride inside a packaged app. */
export const ABOUT_LICENCE_FILES_LINE =
  'License and third-party notices ship with the app, in its resources folder.'

/** Before main answers — and if the read ever fails — the block still names itself. */
export const ABOUT_FALLBACK_NAME = 'Better-Vibe'

/** `Better-Vibe 1.0.0` once main answers; the bare product name before that. */
export function aboutIdentity(info: AppInfo | null): string {
  return info ? `${info.name} ${info.version}` : ABOUT_FALLBACK_NAME
}
