import type { RemoteControlAddress, RemoteControlStatus } from '../../../shared/ipc'

/**
 * The Remote control card's copy (session-stage phase 3) — pure, so the wording
 * and the network tags are testable without rendering.
 *
 * The card has one job: hand the user something they can act on. That means the
 * exact URL to type (token included), a visible token for a phone that already has
 * the page open, and a warning that is specific rather than decorative — the
 * listener really can be driven from anything on the same Wi-Fi.
 */

/** Never buried in a paragraph: this is the honest blast radius, one line. */
export const REMOTE_CONTROL_WARNING =
  'Anyone with the token can send prompts to your sessions. Keep it on Tailscale or trusted Wi-Fi.'

/** The tag shown beside an address, or null for a plain LAN one (no tag needed). */
export function addressTag(address: RemoteControlAddress): string | null {
  return address.kind === 'tailscale' ? 'Tailscale' : null
}

/**
 * The address list to show, primary first.
 *
 * Tailnet first when both exist: ADR-0025's recommended path is the tailnet (real
 * TLS in a proxy's hands, ACL'd reachability), and a user who has Tailscale on both
 * ends should reach for that URL. A LAN-only machine still gets its plain address.
 */
export function orderedAddresses(status: RemoteControlStatus): RemoteControlAddress[] {
  const tailscale = status.addresses.filter((address) => address.kind === 'tailscale')
  const lan = status.addresses.filter((address) => address.kind === 'lan')
  return [...tailscale, ...lan]
}

/**
 * The one-line state the toggle sits beside: off, on at a URL, or a failure with
 * the reason (a port already in use is the common one).
 */
export function describeRemoteControl(status: RemoteControlStatus | null): string {
  if (!status) return 'Reading…'
  if (status.error) return status.error
  if (!status.enabled) return 'Off — nothing is listening.'
  if (status.addresses.length === 0) {
    return `On, port ${status.port} — this machine has no LAN address right now.`
  }
  return `On, port ${status.port}. Open the URL on your phone.`
}
