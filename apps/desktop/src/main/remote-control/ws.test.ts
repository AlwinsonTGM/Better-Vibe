import { describe, expect, it } from 'vitest'
import {
  acceptKey,
  closeFrame,
  encodeMaskedClientFrame,
  encodeTextFrame,
  FrameReader,
  MAX_CLIENT_MESSAGE_BYTES,
  OPCODE,
} from './ws'

/**
 * The hand-rolled WebSocket (no new dependencies): the handshake derivation, the
 * two frame writers, and the incremental reader's awkward cases — a frame split
 * across TCP chunks, fragmentation, an unmasked client frame (a protocol error),
 * and the message-size cap that keeps a hostile peer from making main buffer
 * without limit.
 */

/** Read one unmasked server frame back, for the writer tests. */
function readServerFrame(frame: Buffer): { opcode: number; fin: boolean; payload: Buffer } {
  const first = frame[0]
  const second = frame[1]
  let length = second & 0x7f
  let offset = 2
  if (length === 126) {
    length = frame.readUInt16BE(2)
    offset = 4
  } else if (length === 127) {
    length = frame.readUInt32BE(6)
    offset = 10
  }
  return {
    opcode: first & 0x0f,
    fin: (first & 0x80) !== 0,
    payload: frame.subarray(offset, offset + length),
  }
}

describe('acceptKey', () => {
  it('derives the RFC 6455 §1.3 example value', () => {
    expect(acceptKey('dGhlIHNhbXBsZSBub25jZQ==')).toBe('s3pPLMBiTxaQ9kYGzzhZRbK+xOo=')
  })
})

describe('encodeFrame', () => {
  it('writes a short unmasked text frame with FIN set', () => {
    const frame = encodeTextFrame('hello')
    expect(frame[0]).toBe(0x81)
    expect(frame[1]).toBe(5)
    expect(readServerFrame(frame)).toMatchObject({ opcode: OPCODE.text, fin: true })
    expect(readServerFrame(frame).payload.toString()).toBe('hello')
  })

  it('uses the 16-bit length form past 125 bytes', () => {
    const text = 'x'.repeat(300)
    const frame = encodeTextFrame(text)
    expect(frame[1]).toBe(126)
    expect(readServerFrame(frame).payload.toString()).toBe(text)
  })

  it('uses the 64-bit length form past 65535 bytes', () => {
    const text = 'x'.repeat(70_000)
    const frame = encodeTextFrame(text)
    expect(frame[1]).toBe(127)
    expect(frame.readUInt32BE(2)).toBe(0)
    expect(readServerFrame(frame).payload.length).toBe(text.length)
  })

  it('writes a close frame with its status code', () => {
    const frame = readServerFrame(closeFrame(1008, 'nope'))
    expect(frame.opcode).toBe(OPCODE.close)
    expect(frame.payload.readUInt16BE(0)).toBe(1008)
    expect(frame.payload.subarray(2).toString()).toBe('nope')
  })
})

describe('FrameReader', () => {
  it('reads one masked text message', () => {
    const reader = new FrameReader()
    const result = reader.push(encodeMaskedClientFrame(OPCODE.text, Buffer.from('{"a":1}')))
    expect(result.messages).toEqual(['{"a":1}'])
    expect(result.error).toBeNull()
  })

  it('reassembles a frame split across several TCP chunks', () => {
    const reader = new FrameReader()
    const frame = encodeMaskedClientFrame(OPCODE.text, Buffer.from('a longer message'))
    const results = [
      reader.push(frame.subarray(0, 1)),
      reader.push(frame.subarray(1, 7)),
      reader.push(frame.subarray(7)),
    ]
    expect(results.flatMap((result) => result.messages)).toEqual(['a longer message'])
    expect(results.every((result) => result.error === null)).toBe(true)
  })

  it('reassembles fragmented messages (continuation frames)', () => {
    const reader = new FrameReader()
    const first = reader.push(encodeMaskedClientFrame(OPCODE.text, Buffer.from('one '), false))
    const second = reader.push(encodeMaskedClientFrame(OPCODE.continuation, Buffer.from('two'), true))
    expect(first.messages).toEqual([])
    expect(second.messages).toEqual(['one two'])
  })

  it('reads two messages arriving in one chunk', () => {
    const reader = new FrameReader()
    const chunk = Buffer.concat([
      encodeMaskedClientFrame(OPCODE.text, Buffer.from('first')),
      encodeMaskedClientFrame(OPCODE.text, Buffer.from('second')),
    ])
    expect(reader.push(chunk).messages).toEqual(['first', 'second'])
  })

  it('reports an unmasked client frame as a protocol error', () => {
    const reader = new FrameReader()
    // Hand-built unmasked text frame: second byte's mask bit is clear.
    const result = reader.push(Buffer.from([0x81, 0x01, 0x41]))
    expect(result.error).toEqual({ code: 1002, reason: 'client frames must be masked' })
  })

  it('reports a stray continuation frame', () => {
    const reader = new FrameReader()
    const result = reader.push(encodeMaskedClientFrame(OPCODE.continuation, Buffer.from('x')))
    expect(result.error?.code).toBe(1002)
  })

  it('surfaces pings for the caller to answer', () => {
    const reader = new FrameReader()
    const result = reader.push(encodeMaskedClientFrame(OPCODE.ping, Buffer.from('hb')))
    expect(result.pings.map((ping) => ping.toString())).toEqual(['hb'])
    expect(result.messages).toEqual([])
  })

  it('reports a close frame once', () => {
    const reader = new FrameReader()
    expect(reader.push(encodeMaskedClientFrame(OPCODE.close, Buffer.alloc(0))).closed).toBe(true)
  })

  it('ignores binary and pong frames', () => {
    const reader = new FrameReader()
    const chunk = Buffer.concat([
      encodeMaskedClientFrame(OPCODE.binary, Buffer.from([1, 2, 3])),
      encodeMaskedClientFrame(OPCODE.pong, Buffer.alloc(0)),
      encodeMaskedClientFrame(OPCODE.text, Buffer.from('after')),
    ])
    expect(reader.push(chunk).messages).toEqual(['after'])
  })

  it('refuses a declared length past the message cap without buffering it', () => {
    const reader = new FrameReader()
    const header = Buffer.alloc(10)
    header[0] = 0x81
    header[1] = 0x80 | 127
    header.writeUInt32BE(0, 2)
    header.writeUInt32BE(MAX_CLIENT_MESSAGE_BYTES + 1, 6)
    expect(reader.push(Buffer.concat([header, Buffer.alloc(4)])).error).toEqual({
      code: 1009,
      reason: 'message too large',
    })
  })

  it('refuses an accumulated message past the cap', () => {
    const reader = new FrameReader()
    const chunk = Buffer.alloc(MAX_CLIENT_MESSAGE_BYTES + 2, 0x61)
    // Two full-size fragments: neither alone exceeds the cap, together they do.
    const first = reader.push(encodeMaskedClientFrame(OPCODE.text, chunk.subarray(0, 60_000), false))
    const second = reader.push(
      encodeMaskedClientFrame(OPCODE.continuation, chunk.subarray(0, 60_000), true),
    )
    expect(first.error).toBeNull()
    expect(second.error?.code).toBe(1009)
  })
})
