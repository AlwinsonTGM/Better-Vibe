import { describe, expect, it } from 'vitest'
import type { RemoteControlStatus } from '../../../shared/ipc'
import { addressTag, describeRemoteControl, orderedAddresses } from './remote-control-copy'

/**
 * The Remote control card's wording, pinned as data: which network an address sits
 * on (the tag), which comes first (the recommended path), and what the one-line
 * state says in each of its four situations. Rendering is a thin map over this.
 */

function status(overrides: Partial<RemoteControlStatus> = {}): RemoteControlStatus {
  return {
    enabled: true,
    url: 'http://192.168.1.24:8321/?token=abc',
    token: 'abc',
    addresses: [
      { url: 'http://192.168.1.24:8321/?token=abc', host: '192.168.1.24', kind: 'lan' },
      { url: 'http://100.101.102.103:8321/?token=abc', host: '100.101.102.103', kind: 'tailscale' },
    ],
    port: 8321,
    error: null,
    ...overrides,
  }
}

describe('addressTag', () => {
  it('tags a tailnet address', () => {
    expect(addressTag({ url: 'http://100.101.102.103:8321/', host: '100.101.102.103', kind: 'tailscale' })).toBe(
      'Tailscale',
    )
  })

  it('leaves a LAN address untagged', () => {
    expect(addressTag({ url: 'http://192.168.1.24:8321/', host: '192.168.1.24', kind: 'lan' })).toBeNull()
  })
})

describe('orderedAddresses', () => {
  it('puts the tailnet path first when both exist', () => {
    expect(orderedAddresses(status()).map((address) => address.kind)).toEqual(['tailscale', 'lan'])
  })

  it('keeps a LAN-only machine as it is', () => {
    const lanOnly = status({ addresses: [{ url: 'http://192.168.1.24:8321/', host: '192.168.1.24', kind: 'lan' }] })
    expect(orderedAddresses(lanOnly).map((address) => address.kind)).toEqual(['lan'])
  })

  it('is empty while disabled', () => {
    expect(orderedAddresses(status({ enabled: false, addresses: [] }))).toEqual([])
  })
})

describe('describeRemoteControl', () => {
  it('says it is reading before the first status arrives', () => {
    expect(describeRemoteControl(null)).toBe('Reading…')
  })

  it('says it is off, and that nothing is listening', () => {
    expect(describeRemoteControl(status({ enabled: false, addresses: [] }))).toBe('Off — nothing is listening.')
  })

  it('surfaces a bind failure instead of claiming to be on', () => {
    expect(describeRemoteControl(status({ enabled: false, error: 'Port 8321 is already in use.' }))).toBe(
      'Port 8321 is already in use.',
    )
  })

  it('names the port when it is on', () => {
    expect(describeRemoteControl(status())).toBe('On, port 8321. Open the URL on your phone.')
  })

  it('is honest when the machine has no LAN address', () => {
    expect(describeRemoteControl(status({ addresses: [], url: null }))).toBe(
      'On, port 8321 — this machine has no LAN address right now.',
    )
  })
})
