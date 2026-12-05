import { connect as connectSocket, type Socket } from 'node:net'
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RemoteTranscriptItem } from './protocol'
import {
  handleHttpRequest,
  PAGE_CSP,
  RemoteControlServer,
  type HttpServerLike,
  type RemoteControlServerOptions,
  type RequestLike,
  type ResponseLike,
  type SocketLike,
} from './server'
import { encodeMaskedClientFrame, OPCODE } from './ws'

/**
 * The Remote control listener's two halves, tested without a real network:
 *
 *  - the ROUTER, called directly with a fake request/response — every auth and
 *    status-code rule pinned with no socket at all;
 *  - the CLASS through its INJECTED http factory (a fake proving `start()` binds
 *    the documented host/port and `stop()` closes), plus one loopback port-0
 *    integration pass for the things only a socket can show: the page's CSP
 *    header, a 401 on an unauthenticated upgrade, and a WebSocket round trip.
 *
 * Nothing here ever binds `0.0.0.0` or a fixed port.
 */

const TOKEN = 'f'.repeat(64)
const PAGE = '<!doctype html><title>remote</title>'

const workspaces = (): { id: string; displayName: string; dir: string; threads: never[] }[] => [
  { id: 'w1', displayName: 'app', dir: '/code/app', threads: [] },
]
const transcript = (threadId: string): Promise<RemoteTranscriptItem[]> =>
  Promise.resolve([{ id: 'p1', role: 'user', text: `hello from ${threadId}`, at: 1 }])

function fakeResponse(): { response: ResponseLike; status: () => number; headers: () => Record<string, string>; body: () => string } {
  let status = 0
  let headers: Record<string, string> = {}
  let body = ''
  return {
    response: {
      writeHead: (nextStatus, nextHeaders) => {
        status = nextStatus
        headers = nextHeaders ?? {}
      },
      end: (nextBody) => {
        body = nextBody ?? ''
      },
    },
    status: () => status,
    headers: () => headers,
    body: () => body,
  }
}

function fakeRequest(path: string, headers: IncomingHttpHeaders = {}, method = 'GET'): RequestLike {
  return { method, url: path, headers }
}

describe('handleHttpRequest', () => {
  const statusPayload = (): { version: string; startedAt: number; uptimeMs: number; workspaces: [] } => ({
    version: '1.2.0',
    startedAt: 0,
    uptimeMs: 12,
    workspaces: [],
  })

  function deps(): { token: string; pageHtml: string; transcript: (id: string) => Promise<RemoteTranscriptItem[]> } {
    return { token: TOKEN, pageHtml: PAGE, transcript }
  }

  it('serves the page with a strict CSP, unauthenticated', async () => {
    const res = fakeResponse()
    await handleHttpRequest(deps(), statusPayload, fakeRequest('/'), res.response)
    expect(res.status()).toBe(200)
    expect(res.body()).toBe(PAGE)
    expect(res.headers()['content-security-policy']).toBe(PAGE_CSP)
    expect(res.headers()['cache-control']).toBe('no-store')
  })

  it('refuses /status without a token', async () => {
    const res = fakeResponse()
    await handleHttpRequest(deps(), statusPayload, fakeRequest('/status'), res.response)
    expect(res.status()).toBe(401)
    expect(res.body()).toBe('{"error":"unauthorized"}')
  })

  it('answers /status to a query token', async () => {
    const res = fakeResponse()
    await handleHttpRequest(deps(), statusPayload, fakeRequest(`/status?token=${TOKEN}`), res.response)
    expect(res.status()).toBe(200)
    expect(JSON.parse(res.body())).toMatchObject({ version: '1.2.0', uptimeMs: 12 })
  })

  it('answers /status to a Bearer token', async () => {
    const res = fakeResponse()
    await handleHttpRequest(
      deps(),
      statusPayload,
      fakeRequest('/status', { authorization: `Bearer ${TOKEN}` }),
      res.response,
    )
    expect(res.status()).toBe(200)
  })

  it('answers /transcript with the projected items', async () => {
    const res = fakeResponse()
    await handleHttpRequest(
      deps(),
      statusPayload,
      fakeRequest(`/transcript?threadId=t1&token=${TOKEN}`),
      res.response,
    )
    expect(res.status()).toBe(200)
    expect(JSON.parse(res.body())).toEqual({
      threadId: 't1',
      items: [{ id: 'p1', role: 'user', text: 'hello from t1', at: 1 }],
    })
  })

  it('requires a threadId on /transcript', async () => {
    const res = fakeResponse()
    await handleHttpRequest(deps(), statusPayload, fakeRequest(`/transcript?token=${TOKEN}`), res.response)
    expect(res.status()).toBe(400)
  })

  it('404s an unknown route for an authorized caller', async () => {
    const res = fakeResponse()
    await handleHttpRequest(deps(), statusPayload, fakeRequest(`/nope?token=${TOKEN}`), res.response)
    expect(res.status()).toBe(404)
  })

  it('405s a non-GET method', async () => {
    const res = fakeResponse()
    await handleHttpRequest(deps(), statusPayload, fakeRequest(`/status?token=${TOKEN}`, {}, 'POST'), res.response)
    expect(res.status()).toBe(405)
  })

  it('400s a request with no URL', async () => {
    const res = fakeResponse()
    await handleHttpRequest(deps(), statusPayload, { method: 'GET', url: undefined, headers: {} }, res.response)
    expect(res.status()).toBe(400)
  })
})

/** A fake http server: records what the class asks for, binds nothing. */
class FakeHttpServer implements HttpServerLike {
  handler: ((request: RequestLike, response: ResponseLike) => void) | null = null
  upgrade: ((request: RequestLike, socket: SocketLike, head: Buffer) => void) | null = null
  listened: { port: number; host: string } | null = null
  closed = false
  private errorListener: ((error: Error) => void) | null = null

  constructor(private readonly bindError?: Error) {}

  listen(port: number, host: string, callback: () => void): unknown {
    this.listened = { port, host }
    // A bind failure arrives on 'error' asynchronously, exactly like Node's.
    if (this.bindError) queueMicrotask(() => this.errorListener?.(this.bindError as Error))
    else callback()
    return this
  }

  close(callback: (error?: Error) => void): unknown {
    this.closed = true
    callback()
    return this
  }

  on(event: 'upgrade', listener: (request: RequestLike, socket: SocketLike, head: Buffer) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  on(event: string, listener: never): unknown {
    if (event === 'upgrade') this.upgrade = listener as never
    if (event === 'error') this.errorListener = listener as never
    return this
  }

  address(): { port: number } | string | null {
    return { port: this.listened?.port ?? 0 }
  }
}

function createServerFactory(created: FakeHttpServer[], bindError?: Error) {
  return (handler: (request: RequestLike, response: ResponseLike) => void): HttpServerLike => {
    const server = new FakeHttpServer(bindError)
    server.handler = handler
    created.push(server)
    return server
  }
}

function makeServer(overrides: Partial<RemoteControlServerOptions> = {}): RemoteControlServer {
  return new RemoteControlServer({
    token: TOKEN,
    version: '1.2.0',
    pageHtml: PAGE,
    workspaces,
    transcript,
    send: () => Promise.resolve({ ok: true }),
    now: () => 1_000,
    ...overrides,
  })
}

describe('RemoteControlServer — lifecycle through the injected factory', () => {
  it('binds 0.0.0.0 on the default port only when started', async () => {
    const created: FakeHttpServer[] = []
    const server = makeServer({ createServer: createServerFactory(created) })
    expect(server.running).toBe(false)
    const result = await server.start()
    expect(result).toEqual({ ok: true, port: 8321 })
    expect(created[0]?.listened).toEqual({ port: 8321, host: '0.0.0.0' })
    expect(server.running).toBe(true)
  })

  it('closes the socket on stop and forgets it', async () => {
    const created: FakeHttpServer[] = []
    const server = makeServer({ createServer: createServerFactory(created) })
    await server.start()
    await server.stop()
    expect(created[0]?.closed).toBe(true)
    expect(server.running).toBe(false)
  })

  it('is idempotent in both directions', async () => {
    const created: FakeHttpServer[] = []
    const server = makeServer({ createServer: createServerFactory(created) })
    await server.start()
    await server.start()
    expect(created).toHaveLength(1)
    await server.stop()
    await server.stop()
    expect(server.running).toBe(false)
  })

  it('reports a bind failure instead of throwing', async () => {
    const server = makeServer({
      port: 9999,
      createServer: createServerFactory(
        [],
        Object.assign(new Error('listen EADDRINUSE'), { code: 'EADDRINUSE' }),
      ),
    })
    expect(await server.start()).toEqual({ ok: false, error: 'Port 9999 is already in use.' })
    expect(server.running).toBe(false)
  })

  it('routes a request through the injected handler', async () => {
    const created: FakeHttpServer[] = []
    const server = makeServer({ createServer: createServerFactory(created) })
    await server.start()
    const res = fakeResponse()
    created[0]?.handler?.(fakeRequest('/'), res.response)
    expect(res.status()).toBe(200)
    expect(res.body()).toBe(PAGE)
  })

  it('pushes status changes and teed entries to peers', async () => {
    const created: FakeHttpServer[] = []
    const server = makeServer({ createServer: createServerFactory(created) })
    await server.start()
    // No peers yet: these must be no-ops, not throws.
    server.pushThreadStatus({ threadId: 't1', streaming: true, needsAttention: false })
    server.pushEntry('t1', { t: 'user-prompt', id: 'p1', text: 'hi' })
  })
})

// ─── Loopback integration: the parts only a socket can prove ──────────────────

interface HttpResponse {
  status: number
  headers: IncomingHttpHeaders
  body: string
}

function get(port: number, path: string, headers: Record<string, string> = {}): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, method: 'GET', headers }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => {
        body += chunk
      })
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

/**
 * A minimal RFC 6455 client: handshake, masked frames out, JSON text messages in.
 * Deliberately hand-rolled like the server (no dependency), and it consumes the
 * upgrade response and the first frames from ONE buffer so the hello cannot be
 * swallowed by the handshake read.
 */
class TestSocketClient {
  private buffer = Buffer.alloc(0)
  private pending: string[] = []
  private waiters: ((message: string) => void)[] = []
  private closeWaiters: (() => void)[] = []
  private connected = false
  private handshakeReject: ((error: Error) => void) | null = null
  private openWaiter: (() => void) | null = null

  private constructor(private readonly socket: Socket) {
    socket.on('data', (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk])
      if (!this.connected) {
        this.tryHandshake()
        return
      }
      this.drain()
    })
    socket.on('close', () => {
      for (const waiter of this.closeWaiters.splice(0)) waiter()
    })
  }

  static connect(port: number, path: string): Promise<TestSocketClient> {
    const socket = connectSocket({ host: '127.0.0.1', port })
    const client = new TestSocketClient(socket)
    return new Promise((resolve, reject) => {
      client.handshakeReject = reject
      socket.once('error', reject)
      socket.once('connect', () => {
        socket.write(
          [
            `GET ${path} HTTP/1.1`,
            'Host: 127.0.0.1',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n'),
        )
      })
      client.openWaiter = () => resolve(client)
      socket.once('error', () => reject(new Error('socket error before upgrade')))
    })
  }

  private tryHandshake(): void {
    const end = this.buffer.indexOf('\r\n\r\n')
    if (end === -1) return
    const head = this.buffer.subarray(0, end).toString('latin1')
    const rest = this.buffer.subarray(end + 4)
    if (!head.startsWith('HTTP/1.1 101')) {
      const rejectHandshake = this.handshakeReject
      this.handshakeReject = null
      rejectHandshake?.(new Error(`upgrade refused: ${head.split('\r\n')[0]}`))
      return
    }
    this.connected = true
    const open = this.openWaiter
    this.openWaiter = null
    open?.()
    this.buffer = Buffer.alloc(0)
    if (rest.length > 0) {
      this.buffer = Buffer.concat([this.buffer, rest])
      this.drain()
    }
  }

  nextMessage(): Promise<string> {
    const queued = this.pending.shift()
    if (queued !== undefined) return Promise.resolve(queued)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out waiting for a message')), 3000)
      this.waiters.push((message) => {
        clearTimeout(timer)
        resolve(message)
      })
    })
  }

  /** Resolves when the server drops the socket — however it does. */
  waitForClose(): Promise<void> {
    return new Promise((resolve) => {
      this.closeWaiters.push(resolve)
    })
  }

  send(payload: unknown): void {
    this.socket.write(encodeMaskedClientFrame(OPCODE.text, Buffer.from(JSON.stringify(payload))))
  }

  destroy(): void {
    this.socket.destroy()
  }

  private drain(): void {
    while (this.buffer.length >= 2) {
      const opcode = this.buffer[0] & 0x0f
      let length = this.buffer[1] & 0x7f
      let offset = 2
      if (length === 126) {
        if (this.buffer.length < 4) return
        length = this.buffer.readUInt16BE(2)
        offset = 4
      } else if (length === 127) {
        if (this.buffer.length < 10) return
        length = this.buffer.readUInt32BE(6)
        offset = 10
      }
      if (this.buffer.length < offset + length) return
      const payload = this.buffer.subarray(offset, offset + length).toString('utf8')
      this.buffer = this.buffer.subarray(offset + length)
      if (opcode !== OPCODE.text) continue
      const waiter = this.waiters.shift()
      if (waiter) waiter(payload)
      else this.pending.push(payload)
    }
  }
}

describe('RemoteControlServer — over a loopback socket', () => {
  let server: RemoteControlServer | null = null
  let client: TestSocketClient | null = null

  afterEach(async () => {
    client?.destroy()
    client = null
    await server?.stop()
    server = null
  })

  async function startLoopback(overrides: Partial<RemoteControlServerOptions> = {}): Promise<number> {
    server = makeServer({ port: 0, host: '127.0.0.1', ...overrides })
    const result = await server.start()
    if (!result.ok) throw new Error(result.error)
    return result.port
  }

  it('serves the page with its security headers', async () => {
    const port = await startLoopback()
    const response = await get(port, '/')
    expect(response.status).toBe(200)
    expect(response.headers['content-security-policy']).toBe(PAGE_CSP)
    expect(response.body).toBe(PAGE)
  })

  it('refuses /status without the token and answers with it', async () => {
    const port = await startLoopback({ workspaces })
    expect((await get(port, '/status')).status).toBe(401)
    const authorized = await get(port, '/status', { authorization: `Bearer ${TOKEN}` })
    expect(authorized.status).toBe(200)
    expect(JSON.parse(authorized.body)).toMatchObject({ version: '1.2.0', uptimeMs: 0 })
  })

  it('refuses an unauthenticated upgrade before the handshake', async () => {
    const port = await startLoopback()
    await expect(TestSocketClient.connect(port, '/ws')).rejects.toThrow('401')
  })

  it('accepts an authenticated upgrade and seeds the client', async () => {
    const port = await startLoopback()
    client = await TestSocketClient.connect(port, `/ws?token=${TOKEN}`)
    const hello = JSON.parse(await client.nextMessage())
    expect(hello.type).toBe('hello')
    expect(hello.workspaces).toEqual(workspaces())
  })

  it('routes a send through the injected turn and answers with sent', async () => {
    const sent: { threadId: string; text: string }[] = []
    const port = await startLoopback({
      send: (threadId, text) => {
        sent.push({ threadId, text })
        return Promise.resolve({ ok: true })
      },
    })
    client = await TestSocketClient.connect(port, `/ws?token=${TOKEN}`)
    await client.nextMessage() // hello
    client.send({ type: 'send', threadId: 't1', text: 'run the tests' })
    expect(JSON.parse(await client.nextMessage())).toEqual({ type: 'sent', threadId: 't1' })
    expect(sent).toEqual([{ threadId: 't1', text: 'run the tests' }])
  })

  it('reports a refused send back to the phone', async () => {
    const port = await startLoopback({
      send: () => Promise.resolve({ ok: false, error: 'This Workspace is not open on the desktop.' }),
    })
    client = await TestSocketClient.connect(port, `/ws?token=${TOKEN}`)
    await client.nextMessage()
    client.send({ type: 'send', threadId: 't1', text: 'hi' })
    expect(JSON.parse(await client.nextMessage())).toEqual({
      type: 'error',
      threadId: 't1',
      message: 'This Workspace is not open on the desktop.',
    })
  })

  it('refuses a malformed client message without touching the turn', async () => {
    const send = vi.fn(() => Promise.resolve({ ok: true } as const))
    const port = await startLoopback({ send })
    client = await TestSocketClient.connect(port, `/ws?token=${TOKEN}`)
    await client.nextMessage()
    client.send({ type: 'delete', threadId: 't1' })
    expect(JSON.parse(await client.nextMessage())).toMatchObject({ type: 'error' })
    expect(send).not.toHaveBeenCalled()
  })

  it('fans a status change and a teed entry out to a connected peer', async () => {
    const port = await startLoopback()
    client = await TestSocketClient.connect(port, `/ws?token=${TOKEN}`)
    await client.nextMessage()
    server?.pushThreadStatus({ threadId: 't1', streaming: true, needsAttention: false })
    expect(JSON.parse(await client.nextMessage())).toEqual({
      type: 'status',
      threadId: 't1',
      streaming: true,
      needsAttention: false,
    })
    server?.pushEntry('t1', { t: 'user-prompt', id: 'p1', text: 'from the desk' })
    expect(JSON.parse(await client.nextMessage())).toMatchObject({
      type: 'transcript',
      threadId: 't1',
      item: { role: 'user', text: 'from the desk' },
    })
  })

  it('drops peers on stop, so a disable leaves no live socket', async () => {
    const port = await startLoopback()
    client = await TestSocketClient.connect(port, `/ws?token=${TOKEN}`)
    await client.nextMessage()
    const closed = client.waitForClose()
    await server?.stop()
    server = null
    await expect(closed).resolves.toBeUndefined()
  })
})
