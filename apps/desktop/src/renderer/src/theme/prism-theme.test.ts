import { afterEach, describe, expect, it, vi } from 'vitest'
import { setThemeState } from '../shell/resolved-theme-store'
import { PALETTE_STORAGE_KEY, type PaletteStorage } from './palette-store'
import {
  applyPrismTheme,
  getPalette,
  setPalette,
  startPrismThemeSync,
  subscribePalette,
  type PalettePublisher,
  type ThemeRoot,
} from './prism-theme'

/**
 * The live Prism palette: one family (localStorage) × one resolved light/dark theme
 * (main's push) written onto the document root as the two attributes the ported
 * quadrant blocks key off. The tests drive a fake root, so no DOM is needed, and assert
 * both axes repaint live — the acceptance criterion "switch without restart" — and that
 * the family is reported to main for the window background.
 */

function fakeRoot(): ThemeRoot {
  return { dataset: {} }
}

function fakeStorage(seed: Record<string, string> = {}): PaletteStorage & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed))
  return {
    map,
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

/** The main-process half of the seam: records every reported family. */
function fakeApi(): PalettePublisher & { reported: string[] } {
  const reported: string[] = []
  return {
    reported,
    setThemePalette: async ({ palette }) => {
      reported.push(palette)
      return { preference: 'light', resolved: 'light', palette }
    },
  }
}

afterEach(() => {
  setThemeState({ preference: 'light', resolved: 'light', palette: 'obsidian' })
  setPalette(fakeStorage(), 'obsidian')
})

describe('prism-theme', () => {
  it('writes both attributes together', () => {
    const root = fakeRoot()
    applyPrismTheme(root, 'titanium', 'dark')
    expect(root.dataset).toEqual({ palette: 'titanium', theme: 'dark' })
    applyPrismTheme(root, 'warm', 'light')
    expect(root.dataset).toEqual({ palette: 'warm', theme: 'light' })
  })

  it('persists a choice and notifies subscribers once per real change', () => {
    const storage = fakeStorage()
    const listener = vi.fn()
    const unsubscribe = subscribePalette(listener)

    setPalette(storage, 'warm')
    expect(getPalette()).toBe('warm')
    expect(storage.map.get(PALETTE_STORAGE_KEY)).toBe('warm')
    expect(listener).toHaveBeenCalledTimes(1)

    // Re-selecting the same family still persists (it may have been written elsewhere)
    // but must not rerender the world.
    setPalette(storage, 'warm')
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    setPalette(storage, 'titanium')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('paints the stored family against the resolved theme, then tracks both axes', () => {
    const root = fakeRoot()
    const storage = fakeStorage({ [PALETTE_STORAGE_KEY]: 'titanium' })
    const stop = startPrismThemeSync(storage, fakeApi(), root)
    expect(root.dataset).toEqual({ palette: 'titanium', theme: 'light' })

    // Light/dark half: main pushes a new resolved theme.
    setThemeState({ preference: 'dark', resolved: 'dark', palette: 'obsidian' })
    expect(root.dataset).toEqual({ palette: 'titanium', theme: 'dark' })

    // Family half: a settings click.
    setPalette(storage, 'warm')
    expect(root.dataset).toEqual({ palette: 'warm', theme: 'dark' })

    stop()
    setPalette(storage, 'obsidian')
    setThemeState({ preference: 'light', resolved: 'light', palette: 'obsidian' })
    expect(root.dataset).toEqual({ palette: 'warm', theme: 'dark' })
  })

  it('boots obsidian/dark on a first launch with an empty store', () => {
    const root = fakeRoot()
    const storage = fakeStorage()
    const stop = startPrismThemeSync(storage, fakeApi(), root)
    setThemeState({ preference: 'dark', resolved: 'dark', palette: 'obsidian' })
    expect(root.dataset).toEqual({ palette: 'obsidian', theme: 'dark' })
    stop()
  })

  it('reports the family to main on arm and on every switch', () => {
    const api = fakeApi()
    const storage = fakeStorage({ [PALETTE_STORAGE_KEY]: 'titanium' })
    const stop = startPrismThemeSync(storage, api, fakeRoot())
    // Before the window is revealed, so main never paints the default quadrant's
    // background behind a non-default one (the resize-seam fix).
    expect(api.reported).toEqual(['titanium'])

    setPalette(storage, 'warm')
    expect(api.reported).toEqual(['titanium', 'warm'])
    // Re-selecting the live family is not a change: no duplicate report.
    setPalette(storage, 'warm')
    expect(api.reported).toEqual(['titanium', 'warm'])

    // Disarmed: a stale report after teardown would fight the next arm.
    stop()
    setPalette(storage, 'obsidian')
    expect(api.reported).toEqual(['titanium', 'warm'])
  })

  it('keeps painting when main rejects the report', async () => {
    const root = fakeRoot()
    const storage = fakeStorage({ [PALETTE_STORAGE_KEY]: 'warm' })
    const failing: PalettePublisher = {
      setThemePalette: () => Promise.reject(new Error('no handler')),
    }
    const stop = startPrismThemeSync(storage, failing, root)
    expect(root.dataset).toEqual({ palette: 'warm', theme: 'light' })
    // The rejection is swallowed (logged) rather than thrown into the caller.
    await Promise.resolve()
    stop()
  })
})
