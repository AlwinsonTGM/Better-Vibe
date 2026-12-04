import { describe, expect, it } from 'vitest'
import type { SshHostRecord } from '../../shared/ipc'
import type { ChildProcessLike, SpawnFn } from './client'
import {
  DEFAULT_LAUNCH_COMMAND,
  composeRemoteCommand,
  createSshSpawn,
  normalizeRemoteDir,
  probeHost,
  remoteDirExpression,
  shellQuote,
  sshArgs,
  type SshExecFn,
} from './ssh-spawn'

/**
 * The ssh transport (docs/specs/session-stage.md, phase 2). Every test runs against a
 * fake process factory / fake exec: the contract under test is the ARGV and the
 * composed remote line, and asserting them here is the only way to know what would have
 * been sent to the phone — a real ssh would prove reachability, not correctness.
 */

const HOST: SshHostRecord = {
  id: 'host-1',
  label: 'Termux',
  sshAlias: 'termux',
  addedAt: 1000,
}

const PROOT_HOST: SshHostRecord = {
  ...HOST,
  launchCommand: "proot-distro login ubuntu -- bash -c 'cd . && exec vibe-acp'",
  env: { MISTRAL_API_KEY: 'k-123' },
}

/** Records what the spawn was asked to run and hands back an inert child. */
function fakeSpawn(): SpawnFn & { calls: { command: string; args: string[]; options: unknown }[] } {
  const calls: { command: string; args: string[]; options: unknown }[] = []
  const spawnFn = ((command: string, args: string[], options: unknown) => {
    calls.push({ command, args, options })
    return {} as ChildProcessLike
  }) as SpawnFn & { calls: typeof calls }
  spawnFn.calls = calls
  return spawnFn
}

describe('shellQuote', () => {
  it('wraps plain values and splices an embedded quote', () => {
    expect(shellQuote('/home/u/work')).toBe("'/home/u/work'")
    expect(shellQuote("it's")).toBe(`'it'\\''s'`)
  })

  it('refuses the bytes no quoting can contain', () => {
    expect(() => shellQuote('a\nb')).toThrow(/newline/)
    expect(() => shellQuote('a\0b')).toThrow(/newline/)
  })
})

describe('normalizeRemoteDir', () => {
  it('trims, and keeps absolute and ~-relative dirs as written', () => {
    expect(normalizeRemoteDir(' /home/u/work ')).toBe('/home/u/work')
    expect(normalizeRemoteDir('~/work')).toBe('~/work')
  })

  it('refuses an empty dir and one containing a single quote', () => {
    expect(() => normalizeRemoteDir('  ')).toThrow(/cannot be empty/)
    // Refusing beats mis-quoting: a `'` in a project path is a typo far more often
    // than an intention, and a mis-quoted line could run a different command.
    expect(() => normalizeRemoteDir("/home/it's")).toThrow(/single quote/)
  })
})

describe('composeRemoteCommand', () => {
  it('cds into the quoted dir and execs the default launch command', () => {
    expect(composeRemoteCommand({ remoteDir: '/home/u/work' })).toBe(
      `cd '/home/u/work' && ${DEFAULT_LAUNCH_COMMAND}`,
    )
  })

  it('exports host env BEFORE the cd so the agent inherits it', () => {
    expect(composeRemoteCommand({ remoteDir: '~/work', env: { A: '1', B: 'x y' } })).toBe(
      "export A='1'; export B='x y'; cd \"$HOME\"/'work' && exec vibe-acp",
    )
  })

  it('resolves ~ through $HOME (a quoted tilde does NOT expand)', () => {
    // Found against the real phone: `cd '~'` exits 1, "No such file or directory", because
    // tilde expansion precedes quote removal. `~` is the stage's DEFAULT remote dir, so this
    // is the common path, not an edge case.
    expect(composeRemoteCommand({ remoteDir: '~' })).toBe('cd "$HOME" && exec vibe-acp')
    expect(remoteDirExpression('~/')).toBe(`"$HOME"/''`)
    expect(remoteDirExpression('/home/u/work')).toBe("'/home/u/work'")
    // `~user` needs the remote passwd db — left literal rather than guessed at here.
    expect(remoteDirExpression('~ubuntu')).toBe("'~ubuntu'")
  })

  it('passes a proot launch command through verbatim', () => {
    expect(composeRemoteCommand({ remoteDir: '~', launchCommand: PROOT_HOST.launchCommand })).toBe(
      `cd "$HOME" && proot-distro login ubuntu -- bash -c 'cd . && exec vibe-acp'`,
    )
  })

  it('runs the whole session line inside a shell command when one is set (the proot cd)', () => {
    // Found against the real device: composing `cd '/root' && proot-distro login …` in
    // the OUTER shell fails — the outer side has no /root, so the `&&` never reaches
    // the launch. With a shell command, exports + cd + launch become ONE quoted
    // argument inside the environment that actually owns those paths.
    const composed = composeRemoteCommand({
      remoteDir: '/root',
      shellCommand: 'proot-distro login ubuntu -- bash -c',
      env: { MISTRAL_API_KEY: 'k1' },
    })
    expect(composed).toBe(
      `proot-distro login ubuntu -- bash -c ${shellQuote(
        "export MISTRAL_API_KEY='k1'; cd '/root' && exec vibe-acp",
      )}`,
    )
  })

  it('falls back to the default for a blank launch command', () => {
    expect(composeRemoteCommand({ remoteDir: '~/w', launchCommand: '   ' })).toBe(
      `cd "$HOME"/'w' && exec vibe-acp`,
    )
  })
})

describe('sshArgs', () => {
  it('is non-interactive, single-argument, and bounded', () => {
    expect(sshArgs(HOST, 'true')).toEqual([
      '-o',
      'BatchMode=yes',
      '-o',
      'ConnectTimeout=15',
      '-T',
      'termux',
      'true',
    ])
  })
})

describe('createSshSpawn', () => {
  it('spawns ssh with the composed remote line and TERM=dumb', () => {
    const spawn = fakeSpawn()
    const spawnFn = createSshSpawn(HOST, { cwd: '/home/u/work', env: { PATH: '/usr/bin' }, spawn })
    spawnFn('vibe-acp', [], { env: { PATH: '/usr/bin', HOME: '/home/u' } })

    expect(spawn.calls).toHaveLength(1)
    const [{ command, args, options }] = spawn.calls
    expect(command).toBe('ssh')
    expect(args).toEqual([...sshArgs(HOST, "cd '/home/u/work' && exec vibe-acp")])
    // The client's own `vibe-acp` default must NOT leak: on a remote the launch line is
    // the host's business.
    expect(args.join(' ')).not.toContain('vibe-acp --')
    expect(options).toEqual({ env: { PATH: '/usr/bin', HOME: '/home/u', TERM: 'dumb' } })
  })

  it('honours a proot launch command and its exported env', () => {
    const spawn = fakeSpawn()
    createSshSpawn(PROOT_HOST, { cwd: '~/proj', spawn })('vibe-acp', [], {})
    const remote = spawn.calls[0].args.at(-1)
    expect(remote).toBe(
      `export MISTRAL_API_KEY='k-123'; cd "$HOME"/'proj' && proot-distro login ubuntu -- bash -c 'cd . && exec vibe-acp'`,
    )
  })

  it('surfaces a bad remote dir on the spawn path, not at construction', () => {
    const spawn = fakeSpawn()
    const spawnFn = createSshSpawn(HOST, { cwd: "/tmp/it's", spawn })
    expect(() => spawnFn('vibe-acp', [], {})).toThrow(/single quote/)
    expect(spawn.calls).toHaveLength(0)
  })
})

describe('probeHost', () => {
  /** An exec that answers with one canned result and records its argv. */
  function fakeExec(result: { code: number | null; stdout: string; stderr: string }): {
    exec: SshExecFn
    calls: string[][]
  } {
    const calls: string[][] = []
    const exec: SshExecFn = async (command, args) => {
      calls.push([command, ...args])
      return result
    }
    return { exec, calls }
  }

  it('reports the remote version on success', async () => {
    const { exec, calls } = fakeExec({ code: 0, stdout: 'vibe-acp 3.2.1', stderr: '' })
    expect(await probeHost(HOST, { exec })).toEqual({
      ok: true,
      vibeAcpVersion: 'vibe-acp 3.2.1',
      error: null,
    })
    expect(calls[0][0]).toBe('ssh')
    expect(calls[0].at(-1)).toBe('command -v vibe-acp >/dev/null 2>&1 && vibe-acp --version')
    expect(calls[0]).toContain('termux')
  })

  it('wraps the probe in the host shell command when one is set', async () => {
    const prootHost = { ...HOST, shellCommand: 'proot-distro login ubuntu -- bash -c' }
    const { exec, calls } = fakeExec({ code: 0, stdout: 'vibe-acp 3.2.1', stderr: '' })
    expect(await probeHost(prootHost, { exec })).toEqual({
      ok: true,
      vibeAcpVersion: 'vibe-acp 3.2.1',
      error: null,
    })
    expect(calls[0].at(-1)).toBe(
      `proot-distro login ubuntu -- bash -c ${shellQuote('command -v vibe-acp >/dev/null 2>&1 && vibe-acp --version')}`,
    )
  })

  it('reports the stderr tail when ssh itself fails', async () => {
    const { exec } = fakeExec({ code: 255, stdout: '', stderr: 'ssh: Could not resolve hostname nope' })
    const result = await probeHost(HOST, { exec })
    expect(result.ok).toBe(false)
    expect(result.vibeAcpVersion).toBeNull()
    expect(result.error).toContain('Could not resolve hostname')
  })

  it('names the proot case when the remote command fails silently', async () => {
    const result = await probeHost(PROOT_HOST, { exec: fakeExec({ code: 1, stdout: '', stderr: '' }).exec })
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/not found on the remote PATH/)
  })

  it('reports a missing ssh binary instead of rejecting', async () => {
    const exec: SshExecFn = async () => {
      throw Object.assign(new Error('spawn ssh ENOENT'), { code: 'ENOENT' })
    }
    expect((await probeHost(HOST, { exec })).error).toContain('ENOENT')
  })
})
