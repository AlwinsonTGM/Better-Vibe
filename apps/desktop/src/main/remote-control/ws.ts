import { createHash } from 'node:crypto'

/**
 * A minimal RFC 6455 server-side WebSocket, hand-rolled because the listener
 * ships with NO new dependencies (`node:http` + `node:crypto` only — ADR-0025's
 * placement decision, and a phone remote is not worth a new package in the app
 * every user installs).
 *
 * What is implemented is exactly what this one page needs, and nothing else:
 *
 *  - the opening handshake's `Sec-WebSocket-Accept` derivation (SHA-1 of the
 *    client key + the protocol GUID, base64);
 *  - unmasked server -> client text frames (the server never masks);
 *  - MASKED client -> server frames, with fragmentation reassembled and the
 *    7/16/64-bit length forms all handled;
 *  - `close` (answered once, then the socket is torn down) and `ping` -> `pong`.
 *
 * Deliberately absent: extensions (`permessage-deflate`), subprotocols, binary
 * messages, and the client side. Browsers send none of the first three for a
 * plain `new WebSocket(url)` with no protocol list, so the negotiation is one
 * header check and each frame stays simple enough to reason about — which is the
 * point of hand-rolling it in a security-sensitive module.
 *
 * Every size is bounded: a client message may not exceed
 * {@link MAX_CLIENT_MESSAGE_BYTES}. A frame that would exceed it is a protocol
 * error (close 1009), so a hostile LAN peer cannot make main buffer without limit.
 */

/** The GUID from RFC 6455 §1.3 — a constant, not a secret. */
export const WS_ACCEPT_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

/** The largest client -> server message we accept: one prompt, generously. */
export const MAX_CLIENT_MESSAGE_BYTES = 64 * 1024

export const OPCODE = {
  continuation: 0x0,
  text: 0x1,
  binary: 0x2,
  close: 0x8,
  ping: 0x9,
  pong: 0xa,
} as const

/** The `Sec-WebSocket-Accept` value for a client's `Sec-WebSocket-Key`. */
export function acceptKey(clientKey: string): string {
  return createHash('sha1')
    .update(`${clientKey}${WS_ACCEPT_GUID}`)
    .digest('base64')
}

/**
 * One unmasked server -> client frame. `fin` is always set: the server writes
 * whole messages, so it never fragments.
 */
export function encodeFrame(opcode: number, payload: Buffer): Buffer {
  const length = payload.length
  let header: Buffer
  if (length < 126) {
    header = Buffer.alloc(2)
    header[1] = length
  } else if (length < 65536) {
    header = Buffer.alloc(4)
    header[1] = 126
    header.writeUInt16BE(length, 2)
  } else {
    header = Buffer.alloc(10)
    header[1] = 127
    // A 64-bit length, written as the two 32-bit halves (payloads above 4 GiB are
    // not a thing here, so the high word is always zero).
    header.writeUInt32BE(0, 2)
    header.writeUInt32BE(length, 6)
  }
  header[0] = 0x80 | opcode
  return Buffer.concat([header, payload])
}

/** A text frame — the only kind the server sends. */
export function encodeTextFrame(text: string): Buffer {
  return encodeFrame(OPCODE.text, Buffer.from(text, 'utf8'))
}

/** A close frame carrying a status code (1000 normal, 1008 policy, 1009 too big). */
export function closeFrame(code: number, reason = ''): Buffer {
  const reasonBytes = Buffer.from(reason, 'utf8')
  const payload = Buffer.alloc(2 + reasonBytes.length)
  payload.writeUInt16BE(code, 0)
  reasonBytes.copy(payload, 2)
  return encodeFrame(OPCODE.close, payload)
}

/** One pass of the reader: what a chunk (or a completed fragment) produced. */
export interface FrameReadResult {
  /** Completed text messages, in arrival order. */
  messages: string[]
  /** Ping payloads the caller must answer with a pong. */
  pings: Buffer[]
  /** The client sent a close frame — answer it, then tear the socket down. */
  closed: boolean
  /** A protocol violation; the caller must close (the code is the frame's). */
  error: { code: number; reason: string } | null
}

/**
 * An incremental frame reader: bytes go in as they arrive off the socket, whole
 * messages come out. Stateful by design (a TCP chunk can split a frame anywhere,
 * including mid-header), and pure otherwise — no socket, no timers — so the
 * awkward cases are unit-testable.
 */
export class FrameReader {
  private buffer: Buffer = Buffer.alloc(0)
  /** The opcode of the message being reassembled, or null when between messages. */
  private fragmentOpcode: number | null = null
  private fragments: Buffer[] = []
  private fragmentBytes = 0

  push(chunk: Buffer): FrameReadResult {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk])
    const result: FrameReadResult = { messages: [], pings: [], closed: false, error: null }

    while (result.error === null && !result.closed) {
      const frame = this.readFrame()
      if (frame === null) return result // not enough bytes yet — wait for more
      if (frame.kind === 'error') {
        result.error = { code: frame.code, reason: frame.reason }
        return result
      }
      if (frame.kind === 'ping') {
        result.pings.push(frame.payload)
        continue
      }
      if (frame.kind === 'close') {
        result.closed = true
        return result
      }
      if (frame.kind === 'ignored') continue // pong / binary: nothing to do
      // A data frame: text or a continuation of one.
      if (frame.opcode === OPCODE.continuation) {
        if (this.fragmentOpcode === null) {
          result.error = { code: 1002, reason: 'unexpected continuation frame' }
          return result
        }
      } else {
        this.fragmentOpcode = frame.opcode
        this.fragments = []
        this.fragmentBytes = 0
      }
      this.fragmentBytes += frame.payload.length
      if (this.fragmentBytes > MAX_CLIENT_MESSAGE_BYTES) {
        result.error = { code: 1009, reason: 'message too large' }
        return result
      }
      this.fragments.push(frame.payload)
      if (!frame.fin) continue
      const complete = Buffer.concat(this.fragments)
      const opcode = this.fragmentOpcode
      this.fragmentOpcode = null
      this.fragments = []
      this.fragmentBytes = 0
      // Binary messages are never valid on this page (JSON text only): drop them
      // rather than surface a shape the protocol layer would have to reject.
      if (opcode === OPCODE.text) result.messages.push(complete.toString('utf8'))
    }
    return result
  }

  /** Pull one frame off the buffer, or null when it is still incomplete. */
  private readFrame():
    | { kind: 'data'; fin: boolean; opcode: number; payload: Buffer }
    | { kind: 'ping'; payload: Buffer }
    | { kind: 'close' }
    | { kind: 'ignored' }
    | { kind: 'error'; code: number; reason: string }
    | null {
    if (this.buffer.length < 2) return null
    const first = this.buffer[0]
    const second = this.buffer[1]
    const fin = (first & 0x80) !== 0
    const opcode = first & 0x0f
    // RSV1-3 must be zero: we negotiated no extension, so a set bit is a violation.
    if ((first & 0x70) !== 0) return { kind: 'error', code: 1002, reason: 'reserved bits set' }
    const masked = (second & 0x80) !== 0
    if (!masked) return { kind: 'error', code: 1002, reason: 'client frames must be masked' }

    let length = second & 0x7f
    let offset = 2
    if (length === 126) {
      if (this.buffer.length < 4) return null
      length = this.buffer.readUInt16BE(2)
      offset = 4
    } else if (length === 127) {
      if (this.buffer.length < 10) return null
      const high = this.buffer.readUInt32BE(2)
      const low = this.buffer.readUInt32BE(6)
      if (high !== 0 || low > MAX_CLIENT_MESSAGE_BYTES) {
        return { kind: 'error', code: 1009, reason: 'message too large' }
      }
      length = low
      offset = 10
    }
    if (length > MAX_CLIENT_MESSAGE_BYTES) {
      return { kind: 'error', code: 1009, reason: 'message too large' }
    }
    if (this.buffer.length < offset + 4 + length) return null
    const mask = this.buffer.subarray(offset, offset + 4)
    offset += 4
    const payload = Buffer.allocUnsafe(length)
    for (let i = 0; i < length; i += 1) payload[i] = this.buffer[offset + i] ^ mask[i % 4]
    this.buffer = this.buffer.subarray(offset + length)

    if (opcode === OPCODE.ping) return { kind: 'ping', payload }
    if (opcode === OPCODE.close) return { kind: 'close' }
    if (opcode === OPCODE.pong) return { kind: 'ignored' }
    if (opcode === OPCODE.binary) return { kind: 'ignored' }
    if (opcode !== OPCODE.text && opcode !== OPCODE.continuation) {
      return { kind: 'error', code: 1002, reason: `unknown opcode ${opcode}` }
    }
    return { kind: 'data', fin, opcode, payload }
  }
}

/**
 * A masked client frame — the shape a browser sends. Only used by tests (the app
 * is the server), but it lives here so the reader and writer are defined by the
 * same rules rather than by a fixture that happens to pass.
 */
export function encodeMaskedClientFrame(opcode: number, payload: Buffer, fin = true): Buffer {
  const mask = Buffer.from([0x12, 0x34, 0x56, 0x78])
  const masked = Buffer.allocUnsafe(payload.length)
  for (let i = 0; i < payload.length; i += 1) masked[i] = payload[i] ^ mask[i % 4]
  let header: Buffer
  if (payload.length < 126) {
    header = Buffer.from([(fin ? 0x80 : 0) | opcode, 0x80 | payload.length])
  } else {
    header = Buffer.alloc(4)
    header[0] = (fin ? 0x80 : 0) | opcode
    header[1] = 0x80 | 126
    header.writeUInt16BE(payload.length, 2)
  }
  return Buffer.concat([header, mask, masked])
}
