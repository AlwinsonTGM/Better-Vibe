import { describe, expect, it } from 'vitest'
import type { SshHostRecord } from '../../shared/ipc'
import { createSshReadTextFile, createSshWriteTextFile } from './ssh-fs'
import { shellQuote, type SshExecFn } from './ssh-spawn'

/**
 * The remote `fs/*` answerers (docs/specs/session-stage.md, phase 2). The fake exec is
 * the whole point: what matters is the COMMAND we would send and the bytes we hand
 * back, not that a phone is reachable. The decode/encode assertions also pin the one
 * property the local side gets for free — text that survives the round trip unchanged.
 */

const HOST: SshHostRecord = {
  id: 'host-1',
  label: 'Termux',
  sshAlias: 'termux',
  addedAt: 1000,
}

function fakeExec(result: { code: number | null; stdout: string; stderr: string }): {
  exec: SshExecFn
  commands: string[]
} {
  const commands: string[] = []
  const exec: SshExecFn = async (_command, args) => {
    commands.push(args.at(-1) ?? '')
    return result
  }
  return { exec, commands }
}

describe('createSshReadTextFile', () => {
  it('base64-reads the remote path and decodes it', async () => {
    const content = 'line one\r\nline two\n'
    const { exec, commands } = fakeExec({
      code: 0,
      stdout: Buffer.from(content, 'utf8').toString('base64'),
      stderr: '',
    })
    const read = createSshReadTextFile(HOST, { exec })

    expect(await read('/home/u/proj/a.ts')).toBe(content)
    // A remote path is NEVER resolved against local paths (see ssh-fs.ts) — it travels
    // verbatim, quoted for the remote shell.
    expect(commands[0]).toBe("base64 -w0 '/home/u/proj/a.ts'")
  })

  it('wraps the read in the host shell command when one is set (the proot case)', async () => {
    const prootHost: SshHostRecord = {
      ...HOST,
      launchCommand: "proot-distro login ubuntu -- bash -c 'cd . && exec vibe-acp'",
      shellCommand: 'proot-distro login ubuntu -- bash -c',
    }
    const { exec, commands } = fakeExec({
      code: 0,
      stdout: Buffer.from('hello\n', 'utf8').toString('base64'),
      stderr: '',
    })
    const read = createSshReadTextFile(prootHost, { exec })
    await read('/root/a.ts')
    // The wrap is prefix + ONE quoted word (ssh-spawn's wrapOneShotCommand): the
    // agent's /root only exists INSIDE the distribution, so the read must land in
    // the same environment the agent reads and writes.
    const inner = `base64 -w0 ${shellQuote('/root/a.ts')}`
    expect(commands[0]).toBe(`proot-distro login ubuntu -- bash -c ${shellQuote(inner)}`)
  })

  it('tolerates a wrapped base64 (a host whose base64 ignores -w0)', async () => {
    const content = 'x'.repeat(120)
    const wrapped = Buffer.from(content, 'utf8').toString('base64').replace(/(.{60})/g, '$1\n')
    const read = createSshReadTextFile(HOST, { exec: fakeExec({ code: 0, stdout: wrapped, stderr: '' }).exec })
    expect(await read('/a')).toBe(content)
  })

  it('rejects non-UTF-8 content instead of returning mojibake', async () => {
    const binary = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xff]).toString('base64')
    const read = createSshReadTextFile(HOST, { exec: fakeExec({ code: 0, stdout: binary, stderr: '' }).exec })
    await expect(read('/a.png')).rejects.toThrow(/not valid UTF-8/)
  })

  it('surfaces ssh stderr when the read fails', async () => {
    const read = createSshReadTextFile(HOST, {
      exec: fakeExec({ code: 1, stdout: '', stderr: 'base64: /nope: No such file or directory' }).exec,
    })
    await expect(read('/nope')).rejects.toThrow(/No such file or directory/)
  })
})

describe('createSshWriteTextFile', () => {
  it('writes the content as base64 through base64 -d', async () => {
    const { exec, commands } = fakeExec({ code: 0, stdout: '', stderr: '' })
    const write = createSshWriteTextFile(HOST, { exec })
    const content = "export const x = 'y'\n"

    await write('/home/u/proj/a.ts', content)
    const base64 = Buffer.from(content, 'utf8').toString('base64')
    expect(commands[0]).toBe(`printf %s '${base64}' | base64 -d > '/home/u/proj/a.ts'`)
  })

  it('keeps a quote in the path inert rather than breaking the line', async () => {
    const { exec, commands } = fakeExec({ code: 0, stdout: '', stderr: '' })
    await createSshWriteTextFile(HOST, { exec })("/home/u/it's.txt", 'a')
    expect(commands[0]).toContain("'/home/u/it'\\''s.txt'")
  })

  it('rejects when the remote write fails', async () => {
    const write = createSshWriteTextFile(HOST, {
      exec: fakeExec({ code: 1, stdout: '', stderr: 'sh: cannot create: Permission denied' }).exec,
    })
    await expect(write('/root/a', 'x')).rejects.toThrow(/Permission denied/)
  })
})
