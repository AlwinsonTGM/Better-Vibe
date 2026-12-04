import { timingSafeEqual } from 'node:crypto'
import type { IncomingHttpHeaders } from 'node:http'

/**
 * Token authentication for the Remote control listener (session-stage phase 3).
 *
 * Two transports, one secret. The JSON routes take an `Authorization: Bearer`
 * header because they are `fetch` calls that can set one; the page itself is a
 * plain browser navigation and a `WebSocket` constructor, neither of which can
 * attach headers, so both carry `?token=` in the URL instead. Accepting the
 * header FIRST and the query second keeps the preferred shape preferred: a
 * header never lands in a browser history, a referrer or an access log, while a
 * query parameter can (which is acceptable here only because there are no third
 * parties involved — the URL is typed on the phone and the server logs nothing).
 *
 * Comparison is constant-time. A token is 32 random bytes of hex; a timing
 * oracle on a 256-bit secret is not a realistic attack, but `timingSafeEqual`
 * costs one line and removes the question. Length is compared first because
 * `timingSafeEqual` THROWS on mismatched lengths — that check is also the guard,
 * not an optimization.
 */

/** The query parameter both the page and `/status` accept. */
export const TOKEN_QUERY_PARAM = 'token'

/**
 * The caller's token: a Bearer header when present, else `?token=`.
 *
 * Deliberately tolerant about the header's case (`Bearer`, `bearer`) — the
 * scheme is case-insensitive per RFC 7235 — and strict about everything else: a
 * malformed header yields null rather than falling through to the query, so a
 * caller cannot smuggle a token in a header it thinks we parsed differently.
 */
export function tokenFromRequest(url: URL | null, headers: IncomingHttpHeaders): string | null {
  const authorization = firstHeader(headers.authorization)
  if (authorization !== null) {
    const match = /^bearer\s+(\S+)$/i.exec(authorization.trim())
    return match ? match[1] : null
  }
  const fromQuery = url?.searchParams.get(TOKEN_QUERY_PARAM) ?? null
  return fromQuery && fromQuery.length > 0 ? fromQuery : null
}

/** Constant-time token comparison — false for a missing candidate or a length mismatch. */
export function tokensMatch(candidate: string | null, expected: string): boolean {
  if (!candidate || expected.length === 0) return false
  const a = Buffer.from(candidate, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/** One call the routes and the WebSocket upgrade share: may this request proceed? */
export function isAuthorized(
  url: URL | null,
  headers: IncomingHttpHeaders,
  expectedToken: string,
): boolean {
  return tokensMatch(tokenFromRequest(url, headers), expectedToken)
}

/** Node folds repeated headers into an array; only the first is ever meaningful here. */
function firstHeader(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
  return null
}
