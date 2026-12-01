import { afterEach, describe, expect, it, vi } from 'vitest'
import { setThemeState } from '../shell/resolved-theme-store'
import { PALETTE_STORAGE_KEY, type PaletteStorage } from './palette-store'
import {
  applyPrismTheme,
  getPalette,
  setPalette,
  startPrismThemeSync,
  subscribePalette,
  type ThemeRoot,
} from './prism-theme'

/**
 * The live Prism palette: one family (localStorage) × one resolved light/dark theme
 * (main's push) written onto the document root as the two attributes the ported
 * quadrant blocks key off. The tests drive a fake root, so no DOM is needed, and assert
 * both axes repaint live — the acceptance criterion "switch without restart".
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

afterEach(() => {
  setThemeState({ preference: 'light', resolved: 'light' })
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
    const stop = startPrismThemeSync(storage, root)
    expect(root.dataset).toEqual({ palette: 'titanium', theme: 'light' })

    // Light/dark half: main pushes a new resolved theme.
    setThemeState({ preference: 'dark', resolved: 'dark' })
    expect(root.dataset).toEqual({ palette: 'titanium', theme: 'dark' })

    // Family half: a settings click.
    setPalette(storage, 'warm')
    expect(root.dataset).toEqual({ palette: 'warm', theme: 'dark' })

    stop()
    setPalette(storage, 'obsidian')
    setThemeState({ preference: 'light', resolved: 'light' })
    expect(root.dataset).toEqual({ palette: 'warm', theme: 'dark' })
  })

  it('boots obsidian/dark on a first launch with an empty store', () => {
    const root = fakeRoot()
    const storage = fakeStorage()
    const stop = startPrismThemeSync(storage, root)
    setThemeState({ preference: 'dark', resolved: 'dark' })
    expect(root.dataset).toEqual({ palette: 'obsidian', theme: 'dark' })
    stop()
  })
})
