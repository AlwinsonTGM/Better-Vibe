import { describe, expect, it } from 'vitest'
import {
  HostStore,
  hostsPath,
  normalizeHostInput,
  parseHostsFile,
  type HostFileAccess,
} from './host-store'

/**
 * The SSH session-host registry (docs/specs/session-stage.md, phase 2). The fs seam
 * is a fake in every test: this store's whole job is deciding what is durable versus
 * in-memory, so the tests assert against the FAKE FILE, not just the returned list —
 * a host that only lives in memory would look identical otherwise.
 */

/** An in-memory stand-in for the profile file, recording every write. */
function fakeFileAccess(initial: string | null = null): HostFileAccess & {
  contents: () => string | null
  writes: string[]
} {
  let contents = initial
  const writes: string[] = []
  return {
    contents: () => contents,
    writes,
    read: async () => {
      if (contents === null) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      return contents
    },
    write: async (_path, data) => {
      writes.push(data)
      contents = data
    },
  }
}

const INPUT = { label: 'Termux', sshAlias: 'termux' }

function makeStore(file: HostFileAccess, ids = ['id-1', 'id-2']): HostStore {
  let next = 0
  return new HostStore('/profile', {
    fileAccess: file,
    now: () => 1000,
    mintId: () => ids[next++] ?? `id-${next}`,
  })
}

describe('hostsPath', () => {
  it('lives beside the other profile files', () => {
    expect(hostsPath('/profile')).toMatch(/hosts\.json$/)
  })
})

describe('parseHostsFile', () => {
  it('degrades to empty on garbage, a bare object and a missing array', () => {
    expect(parseHostsFile('not json')).toEqual([])
    expect(parseHostsFile('{"hosts":{}}')).toEqual([])
    expect(parseHostsFile('null')).toEqual([])
  })

  it('drops one malformed row without losing the others', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      hosts: [
        { id: 'a', label: 'A', sshAlias: 'a', addedAt: 1 },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C', sshAlias: 'c', addedAt: 3, launchCommand: 'exec vibe-acp' },
      ],
    })
    expect(parseHostsFile(raw).map((h) => h.id)).toEqual(['a', 'c'])
  })
})

describe('normalizeHostInput', () => {
  it('trims and omits empty optionals', () => {
    expect(normalizeHostInput({ label: ' Termux ', sshAlias: ' termux ', launchCommand: '  ' })).toEqual({
      label: 'Termux',
      sshAlias: 'termux',
    })
  })

  it('keeps a launch command that is present', () => {
    expect(
      normalizeHostInput({ ...INPUT, launchCommand: " proot-distro login ubuntu -- bash -c 'cd . && exec vibe-acp' " }),
    ).toMatchObject({ launchCommand: "proot-distro login ubuntu -- bash -c 'cd . && exec vibe-acp'" })
  })

  it('keeps a shell command that is present, and refuses a leading dash', () => {
    expect(
      normalizeHostInput({ ...INPUT, shellCommand: ' proot-distro login ubuntu -- bash -c ' }),
    ).toMatchObject({ shellCommand: 'proot-distro login ubuntu -- bash -c' })
    // The composed one-shot line STARTS with this value, so a leading dash is the
    // same option-injection shape the alias refuses.
    expect(() => normalizeHostInput({ ...INPUT, shellCommand: ' -n x' })).toThrow(/cannot start with/)
  })

  it('refuses a blank label or alias', () => {
    expect(() => normalizeHostInput({ label: ' ', sshAlias: 'termux' })).toThrow(/label/)
    expect(() => normalizeHostInput({ label: 'Termux', sshAlias: ' ' })).toThrow(/alias/)
  })

  it('refuses an alias ssh would read as an option or an extra argument', () => {
    // `ssh -oProxyCommand=…` — the alias lands in ssh's argv, so a leading dash is
    // an OPTION injection, not a host name.
    expect(() => normalizeHostInput({ ...INPUT, sshAlias: '-oProxyCommand=touch /tmp/x' })).toThrow(
      /cannot start with/,
    )
    expect(() => normalizeHostInput({ ...INPUT, sshAlias: 'termux; rm -rf /' })).toThrow(/may only contain/)
  })

  it('accepts the punctuation real ssh configs use', () => {
    for (const alias of ['termux', 'user@host', 'host:8024', 'my_host-1.example.com']) {
      expect(normalizeHostInput({ ...INPUT, sshAlias: alias }).sshAlias).toBe(alias)
    }
  })

  it('drops env entries whose KEY is not a POSIX identifier', () => {
    const normalized = normalizeHostInput({
      ...INPUT,
      env: { MISTRAL_API_KEY: 'abc', 'BAD KEY': 'x', "ALSO_BAD'": 'y' },
    })
    expect(normalized.env).toEqual({ MISTRAL_API_KEY: 'abc' })
    expect(normalizeHostInput({ ...INPUT, env: { 'BAD KEY': 'x' } }).env).toBeUndefined()
  })
})

describe('HostStore', () => {
  it('starts empty when the file is missing, and reads what is there', async () => {
    const missing = makeStore(fakeFileAccess(null))
    await missing.load()
    expect(missing.list()).toEqual([])

    const present = makeStore(
      fakeFileAccess(JSON.stringify({ hosts: [{ id: 'a', label: 'A', sshAlias: 'a', addedAt: 5 }] })),
    )
    await present.load()
    expect(present.list()).toEqual([{ id: 'a', label: 'A', sshAlias: 'a', addedAt: 5 }])
    expect(present.get('a')).not.toBeNull()
    expect(present.get('nope')).toBeNull()
  })

  it('adds durably and survives a reload', async () => {
    const file = fakeFileAccess(null)
    const store = makeStore(file)
    await store.load()
    const added = await store.add(INPUT)

    expect(added).toEqual({ id: 'id-1', label: 'Termux', sshAlias: 'termux', addedAt: 1000 })
    expect(file.writes).toHaveLength(1)

    const reloaded = makeStore(file)
    await reloaded.load()
    expect(reloaded.list()).toEqual([added])
  })

  it('upserts by ssh alias, keeping the id a Workspace key already carries', async () => {
    const file = fakeFileAccess(null)
    const store = makeStore(file)
    await store.load()
    const first = await store.add(INPUT)
    const second = await store.add({ ...INPUT, label: 'Phone', launchCommand: 'exec vibe-acp' })

    expect(store.list()).toHaveLength(1)
    expect(second.id).toBe(first.id)
    expect(second.addedAt).toBe(first.addedAt)
    expect(second.label).toBe('Phone')
    expect(second.launchCommand).toBe('exec vibe-acp')
  })

  it('removes one host, reporting whether anything went', async () => {
    const file = fakeFileAccess(null)
    const store = makeStore(file)
    await store.load()
    await store.add(INPUT)
    await store.add({ label: 'Pi', sshAlias: 'pi' })

    expect(await store.remove('id-1')).toBe(true)
    expect(store.list().map((h) => h.sshAlias)).toEqual(['pi'])
    expect(await store.remove('id-1')).toBe(false)

    const reloaded = makeStore(file)
    await reloaded.load()
    expect(reloaded.list().map((h) => h.sshAlias)).toEqual(['pi'])
  })

  it('rolls memory back when the write fails, so memory and disk agree', async () => {
    const file = fakeFileAccess(null)
    const store = makeStore({
      ...file,
      write: async () => {
        throw new Error('disk full')
      },
    })
    await store.load()

    await expect(store.add(INPUT)).rejects.toThrow('disk full')
    expect(store.list()).toEqual([])
  })

  it('keeps a rejected write from poisoning the next one', async () => {
    const file = fakeFileAccess(null)
    let fail = true
    const store = makeStore({
      ...file,
      write: async (path, data) => {
        if (fail) throw new Error('transient')
        await file.write(path, data)
      },
    })
    await store.load()

    await expect(store.add(INPUT)).rejects.toThrow('transient')
    fail = false
    const added = await store.add(INPUT)
    expect(store.list()).toEqual([added])
  })
})
