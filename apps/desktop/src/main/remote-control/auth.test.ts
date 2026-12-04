import type { IncomingHttpHeaders } from 'node:http'
import { describe, expect, it } from 'vitest'
import { isAuthorized, tokenFromRequest, tokensMatch } from './auth'

/**
 * Token authentication for the Remote control listener: one secret, two
 * transports (a Bearer header where a fetch can set one, `?token=` where a
 * browser navigation or a WebSocket cannot). These pin the acceptance rule and
 * the constant-time comparison's edge cases — a mismatched length must answer
 * `false` rather than throw, because `timingSafeEqual` throws.
 */

const TOKEN = 'a'.repeat(64)

describe('tokenFromRequest', () => {
  it('reads the Bearer header', () => {
    expect(tokenFromRequest(null, { authorization: `Bearer ${TOKEN}` })).toBe(TOKEN)
  })

  it('accepts the scheme case-insensitively', () => {
    expect(tokenFromRequest(null, { authorization: `bearer ${TOKEN}` })).toBe(TOKEN)
  })

  it('falls back to the query parameter', () => {
    const url = new URL(`http://192.168.1.24:8321/ws?token=${TOKEN}`)
    expect(tokenFromRequest(url, {})).toBe(TOKEN)
  })

  it('prefers the header over the query', () => {
    const url = new URL('http://host:8321/ws?token=from-query')
    expect(tokenFromRequest(url, { authorization: `Bearer ${TOKEN}` })).toBe(TOKEN)
  })

  it('refuses a malformed authorization header instead of falling through', () => {
    const url = new URL(`http://host:8321/status?token=${TOKEN}`)
    expect(tokenFromRequest(url, { authorization: TOKEN })).toBeNull()
  })

  it('ignores an empty token parameter', () => {
    expect(tokenFromRequest(new URL('http://host:8321/status?token='), {})).toBeNull()
  })

  it('returns null when neither transport carries a token', () => {
    expect(tokenFromRequest(new URL('http://host:8321/status'), {})).toBeNull()
  })

  it('reads the first value of a repeated header', () => {
    // `IncomingHttpHeaders.authorization` is typed as a string, but Node folds a
    // repeated header into an array at runtime — the reader tolerates both.
    const repeated = { authorization: [`Bearer ${TOKEN}`, 'Bearer nope'] } as unknown as IncomingHttpHeaders
    expect(tokenFromRequest(null, repeated)).toBe(TOKEN)
  })
})

describe('tokensMatch', () => {
  it('matches an identical token', () => {
    expect(tokensMatch(TOKEN, TOKEN)).toBe(true)
  })

  it('rejects a different token of the same length', () => {
    expect(tokensMatch('b'.repeat(64), TOKEN)).toBe(false)
  })

  it('rejects a length mismatch without throwing', () => {
    expect(tokensMatch('short', TOKEN)).toBe(false)
  })

  it('rejects a missing candidate', () => {
    expect(tokensMatch(null, TOKEN)).toBe(false)
  })

  it('rejects everything when the expected token is empty (an uninitialised store)', () => {
    expect(tokensMatch('', '')).toBe(false)
  })
})

describe('isAuthorized', () => {
  it('authorizes a Bearer header', () => {
    expect(isAuthorized(new URL('http://host:8321/status'), { authorization: `Bearer ${TOKEN}` }, TOKEN)).toBe(true)
  })

  it('authorizes a query token', () => {
    expect(isAuthorized(new URL(`http://host:8321/status?token=${TOKEN}`), {}, TOKEN)).toBe(true)
  })

  it('refuses a wrong token', () => {
    expect(isAuthorized(new URL('http://host:8321/status?token=wrong'), {}, TOKEN)).toBe(false)
  })

  it('refuses a request with no token at all', () => {
    expect(isAuthorized(new URL('http://host:8321/status'), {}, TOKEN)).toBe(false)
  })
})
