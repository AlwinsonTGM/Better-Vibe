import { describe, expect, it } from 'vitest'
import {
  mintRemoteControlToken,
  parseRemoteControlFile,
  RemoteControlStore,
  remoteControlPath,
  type RemoteControlFileAccess,
} from './token-store'

/** The one file the store touches — resolved by the module, never guessed here. */
const FILE = remoteControlPath('/profile')

/**
 * The listener's persisted state: token + enabled flag, in one small JSON file
 * beside `theme.json`. These pin the three properties the design rests on — a
 * fresh install is OFF, the token is minted once and then reused (so a phone's
 * saved URL keeps working), and a corrupt file can never be read as an activation
 * request.
 */

/** An in-memory file system: the store's injected seam, no disk touched. */
function fakeFileAccess(initial: Record<string, string> = {}): RemoteControlFileAccess & {
  files: Record<string, string>
} {
  const files = { ...initial }
  return {
    files,
    read: (filePath) => {
      const contents = files[filePath]
      if (contents === undefined) {
        return Promise.reject(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }))
      }
      return Promise.resolve(contents)
    },
    write: (filePath, contents) => {
      files[filePath] = contents
      return Promise.resolve()
    },
  }
}

describe('mintRemoteControlToken', () => {
  it('is 32 random bytes, hex encoded', () => {
    expect(mintRemoteControlToken()).toMatch(/^[0-9a-f]{64}$/)
  })

  it('does not repeat', () => {
    expect(mintRemoteControlToken()).not.toBe(mintRemoteControlToken())
  })
})

describe('parseRemoteControlFile', () => {
  it('reads a well-formed file', () => {
    expect(parseRemoteControlFile(JSON.stringify({ token: 'abc', enabled: true }))).toEqual({
      token: 'abc',
      enabled: true,
    })
  })

  it('treats only a literal true as enabled', () => {
    expect(parseRemoteControlFile(JSON.stringify({ token: 'abc', enabled: 'yes' })).enabled).toBe(false)
  })

  it('drops a corrupt file entirely', () => {
    expect(parseRemoteControlFile('{oops')).toEqual({ token: null, enabled: false })
  })

  it('drops a token that is not a string, keeping the (explicit) enabled flag', () => {
    // The two fields are validated independently: a bad token earns a fresh one on
    // the next load, but it does not silently undo a user's enabled choice.
    expect(parseRemoteControlFile(JSON.stringify({ token: 42, enabled: true }))).toEqual({
      token: null,
      enabled: true,
    })
  })
})

describe('RemoteControlStore', () => {
  it('mints and persists a token on first run, disabled', async () => {
    const access = fakeFileAccess()
    const store = new RemoteControlStore('/profile', access)
    const state = await store.load()
    expect(state.enabled).toBe(false)
    expect(state.token).toMatch(/^[0-9a-f]{64}$/)
    expect(access.files[FILE]).toContain(state.token)
  })

  it('reuses the persisted token on the next load', async () => {
    const access = fakeFileAccess()
    const first = await new RemoteControlStore('/profile', access).load()
    const second = await new RemoteControlStore('/profile', access).load()
    expect(second.token).toBe(first.token)
    expect(second.enabled).toBe(false)
  })

  it('round-trips the enabled flag', async () => {
    const access = fakeFileAccess()
    const store = new RemoteControlStore('/profile', access)
    const state = await store.load()
    await store.save({ token: state.token, enabled: true })
    expect(await new RemoteControlStore('/profile', access).load()).toEqual({
      token: state.token,
      enabled: true,
    })
  })

  it('replaces a corrupt file with a fresh, disabled state', async () => {
    const access = fakeFileAccess({ [FILE]: 'not json' })
    const state = await new RemoteControlStore('/profile', access).load()
    expect(state.enabled).toBe(false)
    expect(state.token).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.parse(access.files[FILE] ?? '{}')).toEqual({
      token: state.token,
      enabled: false,
    })
  })

  it('degrades to an in-memory token when the file cannot be written', async () => {
    const access: RemoteControlFileAccess = {
      read: () => Promise.reject(Object.assign(new Error('EACCES'), { code: 'EACCES' })),
      write: () => Promise.reject(new Error('EACCES')),
    }
    const state = await new RemoteControlStore('/profile', access).load()
    expect(state.token).toMatch(/^[0-9a-f]{64}$/)
    expect(state.enabled).toBe(false)
  })
})
