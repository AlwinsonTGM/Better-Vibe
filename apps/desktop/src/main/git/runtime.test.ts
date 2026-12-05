import { EventEmitter } from 'node:events'
import type { FSWatcher, WatchListener } from 'node:fs'
import { describe, it, expect, vi } from 'vitest'
import { createWatchFactory, shouldIgnoreWatchedPath } from './runtime'

describe('shouldIgnoreWatchedPath', () => {
  it('ignores heavy churn and build directories on both separators', () => {
    expect(shouldIgnoreWatchedPath('.git\\HEAD')).toBe(true)
    expect(shouldIgnoreWatchedPath('apps/desktop/node_modules/react/index.js')).toBe(true)
    expect(shouldIgnoreWatchedPath('apps\\desktop\\out\\main\\index.js')).toBe(true)
    expect(shouldIgnoreWatchedPath('dist/bundle.js')).toBe(true)
    expect(shouldIgnoreWatchedPath('_research\\donor\\file.ts')).toBe(true)
    expect(shouldIgnoreWatchedPath('pkg/.venv/lib/site.py')).toBe(true)
    expect(shouldIgnoreWatchedPath('pkg\\__pycache__\\mod.pyc')).toBe(true)
  })

  it('allows normal source files', () => {
    expect(shouldIgnoreWatchedPath('apps/desktop/src/main/index.ts')).toBe(false)
    expect(shouldIgnoreWatchedPath('apps\\desktop\\src\\renderer\\App.tsx')).toBe(false)
    expect(shouldIgnoreWatchedPath('README.md')).toBe(false)
  })
})

describe('createWatchFactory', () => {
  it('uses native recursive fs.watch on win32, filters ignored paths, and closes cleanly', () => {
    let listener: WatchListener<string> | undefined
    const fakeWatcher = Object.assign(new EventEmitter(), {
      close: vi.fn(),
    }) as unknown as FSWatcher & { close: ReturnType<typeof vi.fn> }

    const nativeWatch = vi.fn((_dir: unknown, _opts: unknown, cb?: WatchListener<string>) => {
      listener = cb
      return fakeWatcher
    }) as unknown as NonNullable<Parameters<typeof createWatchFactory>[0]>['nativeWatch']
    const chokidar = vi.fn() as unknown as NonNullable<
      Parameters<typeof createWatchFactory>[0]
    >['chokidar']

    const factory = createWatchFactory({ platform: 'win32', nativeWatch, chokidar })
    const onChange = vi.fn()
    const handle = factory('C:\\repo', onChange)

    expect(nativeWatch).toHaveBeenCalledWith('C:\\repo', { recursive: true }, expect.any(Function))
    expect(chokidar).not.toHaveBeenCalled()

    listener?.('change', 'node_modules\\foo\\bar.js')
    listener?.('change', '_research\\bar.ts')
    listener?.('change', '.git\\HEAD')
    expect(onChange).not.toHaveBeenCalled()

    listener?.('change', 'apps\\desktop\\src\\main\\index.ts')
    expect(onChange).toHaveBeenCalledTimes(1)

    // Watcher errors are swallowed without throwing.
    expect(() => fakeWatcher.emit('error', new Error('EMFILE'))).not.toThrow()

    handle.close()
    expect(fakeWatcher.close).toHaveBeenCalledTimes(1)
  })

  it('falls back to chokidar on linux', () => {
    const nativeWatch = vi.fn() as unknown as NonNullable<
      Parameters<typeof createWatchFactory>[0]
    >['nativeWatch']
    const fakeChokidarWatcher = Object.assign(new EventEmitter(), {
      close: vi.fn(),
    })
    const chokidar = vi.fn(() => fakeChokidarWatcher) as unknown as NonNullable<
      Parameters<typeof createWatchFactory>[0]
    >['chokidar']

    const factory = createWatchFactory({ platform: 'linux', nativeWatch, chokidar })
    const onChange = vi.fn()
    const handle = factory('/repo', onChange)

    expect(nativeWatch).not.toHaveBeenCalled()
    expect(chokidar).toHaveBeenCalledWith('/repo', {
      ignoreInitial: true,
      ignored: shouldIgnoreWatchedPath,
    })

    fakeChokidarWatcher.emit('all', 'change', '/repo/src/index.ts')
    expect(onChange).toHaveBeenCalledTimes(1)

    handle.close()
    expect(fakeChokidarWatcher.close).toHaveBeenCalledTimes(1)
  })

  it('falls back to chokidar when nativeWatch throws synchronously', () => {
    const nativeWatch = vi.fn(() => {
      throw new Error('ERR_FEATURE_UNAVAILABLE_ON_PLATFORM')
    }) as unknown as NonNullable<Parameters<typeof createWatchFactory>[0]>['nativeWatch']
    const fakeChokidarWatcher = Object.assign(new EventEmitter(), {
      close: vi.fn(),
    })
    const chokidar = vi.fn(() => fakeChokidarWatcher) as unknown as NonNullable<
      Parameters<typeof createWatchFactory>[0]
    >['chokidar']

    const factory = createWatchFactory({ platform: 'win32', nativeWatch, chokidar })
    const onChange = vi.fn()
    factory('C:\\repo', onChange)

    expect(nativeWatch).toHaveBeenCalledTimes(1)
    expect(chokidar).toHaveBeenCalledTimes(1)
  })
})
