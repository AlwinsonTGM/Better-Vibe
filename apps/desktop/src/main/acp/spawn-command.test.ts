import { sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveAgentSpawn } from './spawn-command'

/**
 * Windows agent resolution: `vibe-acp` has three shapes on disk (a native `.exe`, a
 * `.cmd` shim from an npm/pipx install, and an extensionless shebang script), and
 * `child_process.spawn` can only start the first. These cases pin which shape ends up
 * in `spawn`, because the failure mode otherwise is "the agent never connects" with no
 * error the user can act on.
 */

/** A Windows PATH-style env whose entries are `C:\bin`, `C:\other`. */
const WIN_ENV = {
  PATH: 'C:\\bin;C:\\other',
  ComSpec: 'C:\\Windows\\System32\\cmd.exe',
}

/** An `exists` stub backed by a set of paths (Windows paths, forward-slashed keys). */
function existsIn(paths: string[]): (path: string) => boolean {
  const known = new Set(paths.map((path) => path.split(sep).join('\\')))
  return (path) => known.has(path)
}

describe('resolveAgentSpawn', () => {
  it('leaves non-Windows alone: the shebang is the kernel’s problem there', () => {
    expect(
      resolveAgentSpawn('vibe-acp', [], { platform: 'darwin', env: {}, exists: () => false }),
    ).toEqual({ file: 'vibe-acp', args: [] })
  })

  it('passes a native executable straight through', () => {
    expect(
      resolveAgentSpawn('vibe-acp.exe', [], { platform: 'win32', env: WIN_ENV, exists: () => false }),
    ).toEqual({ file: 'vibe-acp.exe', args: [] })
  })

  it('finds a bare name as .exe on PATH', () => {
    const exists = existsIn(['C:\\bin\\vibe-acp.exe'])
    expect(resolveAgentSpawn('vibe-acp', [], { platform: 'win32', env: WIN_ENV, exists })).toEqual({
      file: 'C:\\bin\\vibe-acp.exe',
      args: [],
    })
  })

  it('runs a .cmd shim through cmd.exe, which is the only way spawn can start it', () => {
    const exists = existsIn(['C:\\bin\\vibe-acp.cmd'])
    expect(resolveAgentSpawn('vibe-acp', [], { platform: 'win32', env: WIN_ENV, exists })).toEqual({
      file: 'C:\\Windows\\System32\\cmd.exe',
      args: ['/d', '/s', '/c', '""C:\\bin\\vibe-acp.cmd""'],
      verbatim: true,
    })
  })

  it('accepts a .cmd name directly (npm puts that on PATH)', () => {
    const exists = existsIn(['C:\\other\\vibe-acp.cmd'])
    expect(
      resolveAgentSpawn('vibe-acp.cmd', [], { platform: 'win32', env: WIN_ENV, exists }),
    ).toEqual({
      file: 'C:\\Windows\\System32\\cmd.exe',
      args: ['/d', '/s', '/c', '""C:\\other\\vibe-acp.cmd""'],
      verbatim: true,
    })
  })

  it('prefers an executable over a batch shim when both are on PATH', () => {
    const exists = existsIn(['C:\\bin\\vibe-acp.exe', 'C:\\bin\\vibe-acp.cmd'])
    expect(resolveAgentSpawn('vibe-acp', [], { platform: 'win32', env: WIN_ENV, exists }).file).toBe(
      'C:\\bin\\vibe-acp.exe',
    )
  })

  it('honours an explicit path the caller resolved', () => {
    const exists = existsIn(['C:\\local\\bin\\vibe-acp.cmd'])
    expect(
      resolveAgentSpawn('C:\\local\\bin\\vibe-acp.cmd', [], {
        platform: 'win32',
        env: WIN_ENV,
        exists,
      }),
    ).toEqual({
      file: 'C:\\Windows\\System32\\cmd.exe',
      args: ['/d', '/s', '/c', '""C:\\local\\bin\\vibe-acp.cmd""'],
      verbatim: true,
    })
  })

  it('never half-quotes argv into a batch command line', () => {
    const exists = existsIn(['C:\\bin\\vibe-acp.cmd'])
    // Unchanged rather than mis-quoted: the caller can see the EINVAL this raises.
    expect(
      resolveAgentSpawn('vibe-acp', ['--stdio'], { platform: 'win32', env: WIN_ENV, exists }),
    ).toEqual({ file: 'vibe-acp', args: ['--stdio'] })
  })

  it('falls back to the bare command when nothing is found (spawn reports ENOENT)', () => {
    expect(
      resolveAgentSpawn('vibe-acp', [], { platform: 'win32', env: WIN_ENV, exists: () => false }),
    ).toEqual({ file: 'vibe-acp', args: [] })
  })

  it('does not spawn an extensionless shebang script on Windows', () => {
    // The old behaviour: libuv found the bare file and CreateProcess refused it.
    const exists = existsIn(['C:\\bin\\vibe-acp'])
    expect(
      resolveAgentSpawn('vibe-acp', [], { platform: 'win32', env: WIN_ENV, exists }).file,
    ).toBe('vibe-acp')
  })
})
