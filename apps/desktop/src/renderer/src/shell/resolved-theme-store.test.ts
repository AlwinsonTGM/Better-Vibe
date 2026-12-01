import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getResolvedTheme,
  getThemeState,
  setThemeState,
  subscribeThemeState,
} from './resolved-theme-store'

afterEach(() => setThemeState({ preference: 'light', resolved: 'light', palette: 'obsidian' }))

describe('resolved-theme-store', () => {
  it('defaults to light', () => {
    expect(getThemeState()).toEqual({ preference: 'light', resolved: 'light', palette: 'obsidian' })
    expect(getResolvedTheme()).toBe('light')
  })

  it('notifies for resolved and preference-only changes', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeThemeState(listener)
    setThemeState({ preference: 'dark', resolved: 'dark', palette: 'obsidian' })
    setThemeState({ preference: 'system', resolved: 'dark', palette: 'obsidian' })
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
  })

  it('does not notify for a repeated state or after unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeThemeState(listener)
    setThemeState({ preference: 'light', resolved: 'light', palette: 'obsidian' })
    unsubscribe()
    setThemeState({ preference: 'dark', resolved: 'dark', palette: 'obsidian' })
    expect(listener).not.toHaveBeenCalled()
  })
})
