import type { NetworkInterfaceInfo } from 'node:os'
import type { RemoteControlAddress } from '../../shared/ipc'

/**
 * Where the phone page can be reached (session-stage phase 3): every non-internal
 * IPv4 this machine has, sorted LAN-first, with 100.64.0.0/10 classified as
 * Tailscale.
 *
 * `os.networkInterfaces()` is injected rather than called here so the
 * classification is a pure function — the interesting cases (loopback, IPv6, a
 * link-local 169.254 lease, a tailnet address beside the LAN one) are fixtures,
 * not whatever this machine happens to have.
 *
 * Why only IPv4: the page is typed as a URL on a phone, and a bracketed IPv6
 * literal (`http://[fe80::1]:8321`) is a hostile thing to ask a person to handle —
 * link-local IPv6 also needs a scope id that does not survive a copy. Tailscale
 * hands every node a 100.x address precisely so this stays simple.
 */

/** The CGNAT block Tailscale allocates node addresses from (100.64.0.0/10). */
export function isTailscaleHost(host: string): boolean {
  const parts = host.split('.')
  if (parts.length !== 4) return false
  const [first, second] = parts.map((part) => Number(part))
  if (!Number.isInteger(first) || !Number.isInteger(second)) return false
  // 100.64.0.0 – 100.127.255.255
  return first === 100 && second >= 64 && second <= 127
}

/** Links-local autoconf addresses (169.254.0.0/16) are never a stable target. */
function isLinkLocal(host: string): boolean {
  return host.startsWith('169.254.')
}

/**
 * Every address the page answers on, LAN first then Tailscale, deduped by host.
 *
 * The token rides in each URL because the page reads it from `location.search` —
 * the Settings card's whole job is to hand the user one line they can type or
 * paste. `port` is the listener's actual bound port, so this stays honest if the
 * default ever moves.
 */
export function remoteControlAddresses(
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>,
  port: number,
  token: string,
): RemoteControlAddress[] {
  const seen = new Set<string>()
  const out: RemoteControlAddress[] = []
  for (const infos of Object.values(interfaces)) {
    for (const info of infos ?? []) {
      // `family` is 'IPv4' on modern Node and 4 on older typings — accept both.
      const family = info.family as string | number
      if (family !== 'IPv4' && family !== 4) continue
      if (info.internal) continue
      const host = info.address
      if (!host || isLinkLocal(host) || seen.has(host)) continue
      seen.add(host)
      out.push({
        url: `http://${host}:${port}/?token=${token}`,
        host,
        kind: isTailscaleHost(host) ? 'tailscale' : 'lan',
      })
    }
  }
  // LAN first (the plain "same Wi-Fi" answer the card headlines), then the
  // tailnet; ties broken by host so the order is stable across launches.
  return out.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'lan' ? -1 : 1
    return a.host.localeCompare(b.host, 'en', { numeric: true })
  })
}
