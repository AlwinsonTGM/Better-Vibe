import type { IncomingHttpHeaders, RequestListener } from 'node:http'
import { createServer as createNodeServer } from 'node:http'
import type { RemoteTranscriptItem } from './protocol'
import {
  entryToServerMessage,
  parseClientMessage,
  type RemoteServerMessage,
  type RemoteStatusPayload,
  type RemoteWorkspaceView,
} from './protocol'
import { isAuthorized } from './auth'
import { acceptKey, closeFrame, encodeFrame, encodeTextFrame, FrameReader, OPCODE } from './ws'
import type { TranscriptEntry } from '../../shared/ipc'

/**
 * The Remote control listener (session-stage phase 3): one `node:http` server in
 * the MAIN process that serves a phone-shaped page over the LAN/Tailscale, so a
 * Thread can be checked on and driven from another device.
 *
 * Scope, deliberately narrow (ADR-0025's supervision cap, first slice): page,
 * `/status`, a read-only transcript, live status/prose over one WebSocket, and ONE
 * client message — send a prompt to an existing Thread. No filesystem, no terminal,
 * no git, no settings mutation, no thread creation. Every capability it has is a
 * relay onto plumbing that already exists and is already tested (`ThreadStatusTracker`,
 * `runPromptTurn`, the transcript stores); nothing new is reachable from a network
 * peer because of this module.
 *
 * BINDING. `0.0.0.0` — all interfaces — and ONLY while the user has it enabled in
 * Settings (`RemoteControlService`, `register-ipc.ts`); the socket does not exist
 * otherwise. That is a knowing trade: ADR-0025 proposes a loopback bind plus
 * `tailscale serve`, and this slice binds the LAN directly because the accepted
 * scope here explicitly includes plain Wi-Fi reachability. What makes it tolerable
 * is the token (256 bits, per install, shown only in Settings) plus the fact that
 * the worst thing a peer can do with it is read a transcript and send a prompt.
 *
 * PORT 8321, fixed rather than random: the URL is typed once on a phone and
 * bookmarked, so a port that moved would mean a trip back to Settings every launch.
 * 8321 is unregistered and outside the block dev servers squat on (3000/4000/5173/
 * 8000/8080), and above 1024 so no elevation is needed. `start()` reports a bind
 * failure (EADDRINUSE) to the caller rather than throwing, so Settings can say so.
 *
 * TESTABILITY. Everything that can be a pure function is one: the router is
 * {@link handleHttpRequest} over a two-method `ResponseLike`, the protocol shapes
 * live in `protocol.ts`, the frames in `ws.ts`. The http factory itself is injected
 * so a test can prove `start()`/`stop()` without binding anything at all, and the
 * integration tests bind loopback port 0 — never `0.0.0.0`, never a fixed port.
 */

/** The default listening port — see the port rationale above. */
export const DEFAULT_REMOTE_CONTROL_PORT = 8321

/** The only production bind address; tests pass `127.0.0.1` instead. */
export const DEFAULT_REMOTE_CONTROL_HOST = '0.0.0.0'

/**
 * The Content-Security-Policy the page is served with. `'unsafe-inline'` for
 * script/style is unavoidable (the page is one self-contained file with no build
 * step, by design) — what it buys is that NOTHING external can load: no remote
 * script, no beacon, no framed embedding, no base-uri rewrite. The real defense
 * against agent-authored content is in the page itself: every payload reaches the
 * DOM through `textContent`, never `innerHTML`.
 */
export const PAGE_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "connect-src 'self' ws: wss:",
  "img-src data:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

/** The response surface the router needs — Node's `ServerResponse` and a fake both fit. */
export interface ResponseLike {
  writeHead(statusCode: number, headers?: Record<string, string>): void
  end(body?: string): void
}

/** The request surface the router needs (Node's `IncomingMessage` fits structurally). */
export interface RequestLike {
  method?: string | undefined
  url?: string | undefined
  headers: IncomingHttpHeaders
}

/** The socket surface the WebSocket side needs (Node's `net.Socket` fits). */
export interface SocketLike {
  write(data: Buffer | string): unknown
  end(): unknown
  destroy(error?: Error): unknown
  on(event: 'data', listener: (chunk: Buffer) => void): unknown
  on(event: 'close' | 'error', listener: () => void): unknown
}

/**
 * Node's factory onto the injected seam. The two casts stay at this ONE boundary:
 * Node's `on`/`listen`/`close` signatures are overloaded in ways the two-method
 * shape this module tests against cannot express, and `ServerResponse` is wider
 * than the two methods the router calls. Nothing else in the module casts.
 */
const NODE_HTTP_FACTORY = (
  handler: (request: RequestLike, response: ResponseLike) => void,
): HttpServerLike =>
  createNodeServer(handler as unknown as RequestListener) as unknown as HttpServerLike

/** The http server surface — the injected seam (and what a fake test implements). */
export interface HttpServerLike {
  listen(port: number, host: string, callback: () => void): unknown
  close(callback: (error?: Error) => void): unknown
  on(event: 'upgrade', listener: (request: RequestLike, socket: SocketLike, head: Buffer) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  address(): { port: number } | string | null
}

export interface RemoteControlServerOptions {
  /** The per-install token every route and the upgrade check against. */
  token: string
  /** The app version, for the page's footer + `/status`. */
  version: string
  /** The single page, injected so tests never read the source tree. */
  pageHtml: string
  /** Live workspace/thread projection (main supplies `toRemoteWorkspaces(...)`). */
  workspaces: () => RemoteWorkspaceView[]
  /** A Thread's conversation so far, from the durable log (agent-free). */
  transcript: (threadId: string) => Promise<RemoteTranscriptItem[]>
  /** Route a prompt through main's existing turn; resolves with the outcome. */
  send: (threadId: string, text: string) => Promise<{ ok: true } | { ok: false; error: string }>
  port?: number
  /** Production default is `0.0.0.0`; tests pass loopback. */
  host?: string
  /** The injected http factory. Defaults to `node:http`'s `createServer`. */
  createServer?: (handler: (request: RequestLike, response: ResponseLike) => void) => HttpServerLike
  now?: () => number
}

/** What `start()` reports — a bind failure must be sayable in Settings, not a throw. */
export type RemoteControlStartResult = { ok: true; port: number } | { ok: false; error: string }

/**
 * The router: one function for every HTTP route, so the auth rule and the
 * security headers sit in exactly one place.
 *
 * `/` is intentionally UNAUTHENTICATED. The page holds no data of its own — it is
 * the same bytes for everyone, and it carries the token-forwarding logic, not the
 * token. Requiring the token to fetch it would mean a phone that mistyped a saved
 * URL could not even reach the screen that asks for one, and would put the secret
 * in one more navigation history.
 */
export async function handleHttpRequest(
  deps: Pick<RemoteControlServerOptions, 'token' | 'pageHtml' | 'transcript'>,
  statusPayload: () => RemoteStatusPayload,
  request: RequestLike,
  response: ResponseLike,
): Promise<void> {
  const url = parseUrl(request.url)
  if (!url) {
    respondJson(response, 400, { error: 'bad request' })
    return
  }
  if (url.pathname === '/') {
    // No-store: the page is versioned with the app, and a cached copy would keep a
    // stale protocol in a phone's tab across an app update.
    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': PAGE_CSP,
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
    })
    response.end(deps.pageHtml)
    return
  }
  if (request.method !== 'GET') {
    respondJson(response, 405, { error: 'method not allowed' })
    return
  }
  if (!isAuthorized(url, request.headers, deps.token)) {
    // Deliberately terse and identical for every failing route: no hint about
    // whether the token was wrong or absent.
    respondJson(response, 401, { error: 'unauthorized' })
    return
  }
  if (url.pathname === '/status') {
    respondJson(response, 200, statusPayload())
    return
  }
  if (url.pathname === '/transcript') {
    const threadId = url.searchParams.get('threadId')
    if (!threadId) {
      respondJson(response, 400, { error: 'threadId required' })
      return
    }
    const items = await deps.transcript(threadId)
    respondJson(response, 200, { threadId, items })
    return
  }
  respondJson(response, 404, { error: 'not found' })
}

function respondJson(response: ResponseLike, status: number, body: unknown): void {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  response.end(JSON.stringify(body))
}

function parseUrl(raw: string | undefined): URL | null {
  if (!raw) return null
  try {
    // A path-only request line needs a base; the host is never used for routing.
    return new URL(raw, 'http://remote-control.invalid')
  } catch {
    return null
  }
}

/**
 * One live WebSocket peer. Owns its socket, its frame reader and nothing else —
 * fan-out lives on the server so a connection can never hold a stale registry.
 */
class Connection {
  readonly reader = new FrameReader()
  private isOpen = true

  constructor(
    private readonly socket: SocketLike,
    /** Called once per completed client message; the server routes it. */
    private readonly onMessage: (raw: string) => void,
    /** Called once when the socket is gone, however it went. */
    private readonly onClose: () => void,
  ) {
    socket.on('data', (chunk: Buffer) => this.receive(chunk))
    socket.on('close', () => this.terminate())
    socket.on('error', () => this.terminate())
  }

  send(message: RemoteServerMessage): void {
    if (!this.isOpen) return
    this.write(encodeTextFrame(JSON.stringify(message)))
  }

  close(code: number, reason = ''): void {
    if (!this.isOpen) return
    this.write(closeFrame(code, reason))
    this.isOpen = false
    this.socket.end()
  }

  private receive(chunk: Buffer): void {
    if (!this.isOpen) return
    const result = this.reader.push(chunk)
    for (const ping of result.pings) this.write(encodeFrame(OPCODE.pong, ping))
    for (const message of result.messages) this.onMessage(message)
    if (result.error) {
      this.close(result.error.code, result.error.reason)
      return
    }
    if (result.closed) this.close(1000)
  }

  private write(data: Buffer): void {
    try {
      this.socket.write(data)
    } catch {
      // A dead socket is not an error worth propagating: the close handler cleans up.
      this.terminate()
    }
  }

  private terminate(): void {
    if (!this.isOpen) return
    this.isOpen = false
    this.onClose()
    try {
      this.socket.destroy()
    } catch {
      // already gone
    }
  }
}

/**
 * The listener. `start()` binds, `stop()` tears down (and drops every live
 * connection, so a peer cannot keep a socket open past a disable), and the two
 * `push*` methods are the fan-out main's own event flow calls into.
 *
 * Nothing here reads Electron: the caller passes a version string, the page text,
 * a workspace projection and a send callback. That is what keeps the whole
 * network-facing surface unit-testable.
 */
export class RemoteControlServer {
  private token: string
  private readonly version: string
  private readonly pageHtml: string
  /** The configured port; {@link boundPort} is what actually bound (port 0 tests). */
  private readonly configuredPort: number
  private readonly host: string
  private readonly createServerFactory: (handler: (request: RequestLike, response: ResponseLike) => void) => HttpServerLike
  private readonly now: () => number
  private server: HttpServerLike | null = null
  private boundPort: number
  private startedAt = 0
  private readonly connections = new Set<Connection>()

  constructor(private readonly options: RemoteControlServerOptions) {
    this.token = options.token
    this.version = options.version
    this.pageHtml = options.pageHtml
    this.configuredPort = options.port ?? DEFAULT_REMOTE_CONTROL_PORT
    this.host = options.host ?? DEFAULT_REMOTE_CONTROL_HOST
    this.createServerFactory = options.createServer ?? NODE_HTTP_FACTORY
    this.now = options.now ?? Date.now
    this.boundPort = this.configuredPort
  }

  /**
   * Hand the server the per-install token once it has been read from disk. It
   * arrives AFTER construction because the persisted state loads asynchronously
   * and the listener must exist (as a value) before then — an empty token simply
   * authorizes nobody, which is the safe state to be in while unloaded.
   */
  setToken(token: string): void {
    this.token = token
  }

  /** Whether the listener is bound right now. */
  get running(): boolean {
    return this.server !== null
  }

  /** The port actually bound (a test's port 0 resolves to the real one here). */
  get port(): number {
    return this.boundPort
  }

  /** `/status` and the connect-time `hello` share this body. */
  statusPayload(): RemoteStatusPayload {
    const now = this.now()
    return {
      version: this.version,
      startedAt: this.startedAt,
      uptimeMs: this.startedAt === 0 ? 0 : now - this.startedAt,
      workspaces: this.options.workspaces(),
    }
  }

  /**
   * Bind the socket. Idempotent (a second call while running is a no-op success),
   * and a bind failure is RETURNED, never thrown: "port 8321 is already in use" is
   * a sentence Settings has to be able to show.
   */
  start(): Promise<RemoteControlStartResult> {
    if (this.server) return Promise.resolve({ ok: true, port: this.boundPort })
    return new Promise((resolve) => {
      let settled = false
      const settle = (result: RemoteControlStartResult): void => {
        if (settled) return
        settled = true
        if (result.ok) {
          this.server = server
          this.startedAt = this.now()
        } else {
          try {
            server.close(() => {})
          } catch {
            // nothing was ever bound
          }
        }
        resolve(result)
      }
      const server = this.createServerFactory((request, response) => {
        void this.route(request, response)
      })
      server.on('upgrade', (request, socket) => this.routeUpgrade(request, socket))
      server.on('error', (error: Error) => {
        if (this.server) {
          // A post-bind error (e.g. a failed accept) must not leave a half-dead
          // listener claiming to be up.
          this.server = null
          this.startedAt = 0
          return
        }
        settle({ ok: false, error: describeBindError(error, this.configuredPort) })
      })
      try {
        server.listen(this.configuredPort, this.host, () => {
          const address = server.address()
          if (address && typeof address === 'object') this.boundPort = address.port
          settle({ ok: true, port: this.boundPort })
        })
      } catch (error) {
        settle({
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    })
  }

  /**
   * Close the listener and drop every peer. Idempotent, and it resolves even when
   * `close()` never calls back (a socket was already closing): a disabled listener
   * must not leave a hang on the Settings toggle.
   */
  stop(): Promise<void> {
    const server = this.server
    this.server = null
    this.startedAt = 0
    for (const connection of [...this.connections]) connection.close(1001, 'server disabled')
    this.connections.clear()
    if (!server) return Promise.resolve()
    return new Promise((resolve) => {
      try {
        server.close(() => resolve())
      } catch {
        resolve()
      }
    })
  }

  /** Mirror one Thread status change to every peer (called from `emitThreadStatus`). */
  pushThreadStatus(change: { threadId: string; streaming: boolean; needsAttention: boolean }): void {
    this.broadcast({
      type: 'status',
      threadId: change.threadId,
      streaming: change.streaming,
      needsAttention: change.needsAttention,
    })
  }

  /**
   * Mirror one TEED transcript entry — the live half of the phone's transcript.
   *
   * Main's `TranscriptBridge` is the single chokepoint every conversation input
   * crosses, so subscribing there (rather than to `acp:event`) is what makes the
   * phone's stream identical to what a reopen would replay: prompts typed at the
   * desk, the agent's chunks, a turn's error.
   */
  pushEntry(threadId: string, entry: TranscriptEntry): void {
    const message = entryToServerMessage(threadId, entry, this.now())
    if (message) this.broadcast(message)
  }

  private broadcast(message: RemoteServerMessage): void {
    if (this.connections.size === 0) return
    for (const connection of this.connections) connection.send(message)
  }

  private async route(request: RequestLike, response: ResponseLike): Promise<void> {
    try {
      await handleHttpRequest(
        {
          token: this.token,
          pageHtml: this.pageHtml,
          transcript: this.options.transcript,
        },
        () => this.statusPayload(),
        request,
        response,
      )
    } catch (error) {
      console.error(`[remote-control] request failed: ${error instanceof Error ? error.message : String(error)}`)
      try {
        respondJson(response, 500, { error: 'server error' })
      } catch {
        // headers already sent — nothing useful left to do
      }
    }
  }

  /**
   * The WebSocket upgrade: authenticate BEFORE the handshake, so an unauthenticated
   * peer never gets a 101 and never enters the connection set. A 401 is written as
   * a plain HTTP response on the raw socket, which is what a browser reports as a
   * failed upgrade.
   */
  private routeUpgrade(request: RequestLike, socket: SocketLike): void {
    const url = parseUrl(request.url)
    if (!url || !isAuthorized(url, request.headers, this.token)) {
      rejectUpgrade(socket, 401, 'Unauthorized')
      return
    }
    const key = typeof request.headers['sec-websocket-key'] === 'string'
      ? request.headers['sec-websocket-key']
      : null
    const upgrade = typeof request.headers.upgrade === 'string' ? request.headers.upgrade.toLowerCase() : ''
    if (!key || upgrade !== 'websocket') {
      rejectUpgrade(socket, 400, 'Bad Request')
      return
    }
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey(key)}`,
        '',
        '',
      ].join('\r\n'),
    )
    const connection = new Connection(
      socket,
      (raw) => void this.handleClientMessage(connection, raw),
      () => this.connections.delete(connection),
    )
    this.connections.add(connection)
    // The connect-time seed: everything the page needs to paint its list, in one
    // message, so a reconnect is self-healing without a second round trip.
    connection.send({ type: 'hello', ...this.statusPayload() })
  }

  /** The ONE client message: send a prompt to an existing Thread. */
  private async handleClientMessage(connection: Connection, raw: string): Promise<void> {
    const parsed = parseClientMessage(raw)
    if (!parsed.ok) {
      connection.send({ type: 'error', threadId: null, message: parsed.reason })
      return
    }
    const { threadId, text } = parsed.message
    try {
      const result = await this.options.send(threadId, text)
      if (result.ok) connection.send({ type: 'sent', threadId })
      else connection.send({ type: 'error', threadId, message: result.error })
    } catch (error) {
      connection.send({
        type: 'error',
        threadId,
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }
}

function rejectUpgrade(socket: SocketLike, status: number, reason: string): void {
  const body = `${status} ${reason}`
  try {
    socket.write(
      [
        `HTTP/1.1 ${status} ${reason}`,
        'Connection: close',
        'Content-Type: text/plain; charset=utf-8',
        `Content-Length: ${Buffer.byteLength(body)}`,
        '',
        body,
      ].join('\r\n'),
    )
    socket.end()
  } catch {
    socket.destroy()
  }
}

/** Turn a bind error into the sentence Settings shows. */
function describeBindError(error: Error, port: number): string {
  const code = (error as NodeJS.ErrnoException).code
  if (code === 'EADDRINUSE') return `Port ${port} is already in use.`
  if (code === 'EACCES') return `Not allowed to listen on port ${port}.`
  return error.message
}
