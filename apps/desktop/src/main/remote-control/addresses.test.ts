import type { NetworkInterfaceInfo } from 'node:os'
import { describe, expect, it } from 'vitest'
import { isTailscaleHost, remoteControlAddresses } from './addresses'

/**
 * Where the phone page is reachable. The classification is what makes the
 * Settings card honest ("this is your Wi-Fi, this is your tailnet"), so the
 * fixtures are the awkward leases a real machine actually has: loopback, an
 * internal bridge, an IPv6 stack, a self-assigned 169.254 address, and a tailnet
 * address beside the LAN one.
 */

function iface(address: string, family: 'IPv4' | 'IPv6', internal = false): NetworkInterfaceInfo {
  return {
    address,
    family,
    internal,
    netmask: family === 'IPv4' ? '255.255.255.0' : 'ffff:ffff:ffff:ffff::',
    mac: '00:00:00:00:00:00',
    cidr: null,
    scopeid: 0,
  } as NetworkInterfaceInfo
}

const TOKEN = 'abc123'

describe('isTailscaleHost', () => {
  it('recognises the 100.64.0.0/10 block', () => {
    expect(isTailscaleHost('100.64.0.1')).toBe(true)
    expect(isTailscaleHost('100.101.102.103')).toBe(true)
    expect(isTailscaleHost('100.127.255.255')).toBe(true)
  })

  it('rejects neighbours of that block', () => {
    expect(isTailscaleHost('100.63.255.255')).toBe(false)
    expect(isTailscaleHost('100.128.0.1')).toBe(false)
    expect(isTailscaleHost('192.168.1.10')).toBe(false)
  })

  it('rejects anything that is not an IPv4 literal', () => {
    expect(isTailscaleHost('fd7a:115c:a1e0::1')).toBe(false)
    expect(isTailscaleHost('100.64')).toBe(false)
  })
})

describe('remoteControlAddresses', () => {
  it('lists a LAN address with the port and token in the URL', () => {
    const addresses = remoteControlAddresses({ en0: [iface('192.168.1.24', 'IPv4')] }, 8321, TOKEN)
    expect(addresses).toEqual([
      { url: `http://192.168.1.24:8321/?token=${TOKEN}`, host: '192.168.1.24', kind: 'lan' },
    ])
  })

  it('skips loopback, internal interfaces, IPv6 and link-local leases', () => {
    const addresses = remoteControlAddresses(
      {
        lo0: [iface('127.0.0.1', 'IPv4', true)],
        bridge0: [iface('10.0.0.2', 'IPv4', true)],
        en0: [iface('fe80::1', 'IPv6'), iface('169.254.10.4', 'IPv4'), iface('192.168.1.24', 'IPv4')],
      },
      8321,
      TOKEN,
    )
    expect(addresses.map((address) => address.host)).toEqual(['192.168.1.24'])
  })

  it('tags a tailnet address and puts the LAN one first', () => {
    const addresses = remoteControlAddresses(
      {
        utun4: [iface('100.101.102.103', 'IPv4')],
        en0: [iface('192.168.1.24', 'IPv4')],
      },
      8321,
      TOKEN,
    )
    expect(addresses.map((address) => [address.host, address.kind])).toEqual([
      ['192.168.1.24', 'lan'],
      ['100.101.102.103', 'tailscale'],
    ])
  })

  it('dedupes a host that appears on two interfaces', () => {
    const addresses = remoteControlAddresses(
      { en0: [iface('192.168.1.24', 'IPv4')], en1: [iface('192.168.1.24', 'IPv4')] },
      8321,
      TOKEN,
    )
    expect(addresses).toHaveLength(1)
  })

  it('is empty when the machine has no usable address', () => {
    expect(remoteControlAddresses({ lo0: [iface('127.0.0.1', 'IPv4', true)] }, 8321, TOKEN)).toEqual([])
  })

  it('treats a hand-written entry without an interface list as empty', () => {
    expect(remoteControlAddresses({ en0: undefined }, 8321, TOKEN)).toEqual([])
  })
})
