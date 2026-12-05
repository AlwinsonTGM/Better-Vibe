import type { ListMetadataResult, VibeDetectResult } from '../../../shared/ipc'

/**
 * What the main area should foreground when nothing is connected/selected:
 * - `needs-install` — detection finished and `vibe` / `vibe-acp` is missing, so the
 *   user can't do anything until they install it; the environment status is surfaced
 *   prominently in the outlet rather than tucked away in settings.
 * - `no-workspaces` — the toolchain is present but no Workspaces have been opened yet,
 *   so the empty state nudges Open-project.
 * - `idle` — everything's installed and Workspaces exist; the empty state is just a
 *   neutral placeholder and the environment status lives behind the settings affordance.
 */
export type FirstRunState = 'needs-install' | 'no-workspaces' | 'idle'

/**
 * Pure derivation (no React, no IPC) of the first-run / empty-state to show. A
 * still-pending detection (`detect === null`) is NOT treated as missing — we don't
 * flash `needs-install` before the check resolves. `needs-install` wins over
 * `no-workspaces`: a missing toolchain blocks regardless of how many Workspaces exist.
 *
 * `hasSshHosts` (docs/specs/session-stage.md, phase 2) keeps a configured SSH host from
 * being unreachable on a fresh install: the `no-workspaces` hero only offers "Open
 * project", so a user whose project lives on another machine would have to create a
 * throwaway local Workspace first just to see the host chip. With a host configured the
 * stage is reachable and its own host chip can start a remote session. Defaulted to
 * false, so every existing call site (and every local-only install) is unchanged.
 */
export function firstRunState(
  detect: VibeDetectResult | null,
  recents: ListMetadataResult,
  options: { hasSshHosts?: boolean } = {},
): FirstRunState {
  if (detect !== null && (!detect.vibeFound || !detect.vibeAcpFound)) return 'needs-install'
  if (recents.length === 0 && !options.hasSshHosts) return 'no-workspaces'
  return 'idle'
}
