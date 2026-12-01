import { describe, expect, it } from 'vitest'
import { resolveTheme, PRISM_CANVAS, themeBackground } from './resolve-theme'

describe('resolveTheme', () => {
  it('keeps explicit preferences independent of the OS', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('light', false)).toBe('light')
    expect(resolveTheme('dark', true)).toBe('dark')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('resolves system through the OS preference', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
})

describe('themeBackground', () => {
  it('paints a valid colour for every quadrant', () => {
    for (const [palette, quadrants] of Object.entries(PRISM_CANVAS)) {
      for (const [resolved, colour] of Object.entries(quadrants)) {
        expect(colour, `${palette}/${resolved}`).toMatch(/^#[0-9a-f]{6}$/i)
        expect(themeBackground(palette as 'obsidian', resolved as 'dark')).toBe(colour)
      }
    }
  })

  it("matches the donor quadrant canvases the renderer paints (prism-tokens.css)", () => {
    expect(PRISM_CANVAS.obsidian).toEqual({ dark: '#0e0e11', light: '#f4f7fb' })
    expect(PRISM_CANVAS.titanium).toEqual({ dark: '#0b0d14', light: '#f6f7fb' })
    expect(PRISM_CANVAS.warm).toEqual({ dark: '#141413', light: '#f6f4ee' })
  })
})
