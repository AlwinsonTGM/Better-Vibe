import { describe, expect, it } from 'vitest'
import { join, resolve } from 'node:path'
import { resolveWorkspacePath } from './resolve-workspace-path'

/**
 * The SUT resolves with node:path (`join`/`resolve`/`isAbsolute`), which is
 * separator-aware, so the fixtures and expectations are BUILT with node:path
 * from the real filesystem root instead of spelled as POSIX literals: a
 * hardcoded `/Users/...` expectation can never match the `\`-separated result
 * on Windows. `resolve('/')` is `/` on POSIX and `C:\` (the current drive) on
 * Windows, so every case keeps its exact shape on both platforms. See the root
 * AGENTS.md Windows note.
 */
const FS_ROOT = resolve('/')
const HOME = join(FS_ROOT, 'Users', 'dev')
const WORKSPACE = join(HOME, 'project')

describe('resolveWorkspacePath', () => {
  it('passes an absolute path through unchanged', () => {
    const absolute = join(FS_ROOT, 'etc', 'hosts')
    expect(resolveWorkspacePath(WORKSPACE, absolute, HOME)).toBe(absolute)
  })

  it('resolves a bare relative path against the Workspace cwd', () => {
    expect(resolveWorkspacePath(WORKSPACE, 'src/index.ts', HOME)).toBe(
      join(WORKSPACE, 'src', 'index.ts'),
    )
  })

  it('resolves a `./`-prefixed path against the Workspace cwd', () => {
    expect(resolveWorkspacePath(WORKSPACE, './README.md', HOME)).toBe(
      join(WORKSPACE, 'README.md'),
    )
  })

  it('normalizes `..` segments against the Workspace cwd', () => {
    expect(resolveWorkspacePath(WORKSPACE, '../sibling/file.ts', HOME)).toBe(
      join(HOME, 'sibling', 'file.ts'),
    )
  })

  it('expands a `~/`-prefixed path against the home directory', () => {
    expect(resolveWorkspacePath(WORKSPACE, '~/notes/todo.md', HOME)).toBe(
      join(HOME, 'notes', 'todo.md'),
    )
  })

  it('expands a bare `~` to the home directory', () => {
    expect(resolveWorkspacePath(WORKSPACE, '~', HOME)).toBe(HOME)
  })

  it('trims surrounding whitespace before resolving', () => {
    expect(resolveWorkspacePath(WORKSPACE, '  src/app.ts  ', HOME)).toBe(
      join(WORKSPACE, 'src', 'app.ts'),
    )
  })
})
