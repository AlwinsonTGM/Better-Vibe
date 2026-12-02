import { describe, expect, it } from 'vitest'
import { join, resolve } from 'node:path'
import { isWithinDir } from './open-target'

/**
 * `isWithinDir` compares with the platform separator (node:path `sep`), so the
 * fixtures here are BUILT with `join` from the real filesystem root rather than
 * spelled as POSIX literals: a hardcoded `/Users/...` string never contains the
 * Windows `\`, so the containment test can only fail there for no reason in the
 * code under test. `resolve('/')` is `/` on POSIX and `C:\` (the current drive)
 * on Windows, so every fixture keeps its exact shape on both platforms. See the
 * root AGENTS.md Windows note.
 */
const FS_ROOT = resolve('/')
const ROOT = join(FS_ROOT, 'Users', 'dev', 'project')

describe('isWithinDir', () => {
  it('accepts a file directly inside the dir', () => {
    expect(isWithinDir(ROOT, join(ROOT, 'src', 'app.ts'))).toBe(true)
  })

  it('accepts the dir itself', () => {
    expect(isWithinDir(ROOT, ROOT)).toBe(true)
  })

  it('rejects a path outside the dir', () => {
    expect(isWithinDir(ROOT, join(FS_ROOT, 'etc', 'passwd'))).toBe(false)
    expect(isWithinDir(ROOT, join(FS_ROOT, 'Users', 'dev', '.ssh', 'id_rsa'))).toBe(false)
  })

  it('rejects a parent-directory escape', () => {
    expect(isWithinDir(ROOT, join(FS_ROOT, 'Users', 'dev', 'sibling', 'file.ts'))).toBe(false)
  })

  it('rejects a sibling dir that shares a name prefix', () => {
    expect(isWithinDir(ROOT, join(FS_ROOT, 'Users', 'dev', 'project-evil', 'file.ts'))).toBe(false)
  })

  it('rejects everything for an empty dir', () => {
    expect(isWithinDir('', '/anything')).toBe(false)
  })
})
