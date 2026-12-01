import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { assertBuilt, launch } from './launch'

/**
 * The Prism palette quadrants (T1): all six apply, switch live with no restart, and the
 * family survives a relaunch. The light/dark half comes from the existing Theme control,
 * the family from the new Palette control — together they are the six-quadrant matrix.
 *
 * Colours are asserted on the CANVAS element's computed `background-color` (what the eye
 * sees) rather than on the `--background` custom property, whose serialization depends on
 * the `var()` chain through the `--bv-*` palette tokens.
 */

test.beforeAll(() => {
  assertBuilt()
})

/** Canvas + sidebar colours per quadrant, straight from the ported donor blocks. */
const QUADRANTS = {
  obsidian: { dark: ['rgb(14, 14, 17)', 'rgb(9, 9, 11)'], light: ['rgb(244, 247, 251)', 'rgb(232, 238, 246)'] },
  titanium: { dark: ['rgb(11, 13, 20)', 'rgb(8, 10, 16)'], light: ['rgb(246, 247, 251)', 'rgb(239, 241, 247)'] },
  warm: { dark: ['rgb(20, 20, 19)', 'rgb(16, 16, 15)'], light: ['rgb(246, 244, 238)', 'rgb(235, 230, 220)'] },
} as const

/**
 * The app canvas's and sidebar's painted colour. Evaluated as a string expression (like
 * `theme.spec.ts` does) because the e2e project typechecks against `lib: ES2023` with no
 * DOM types; the expression runs in the renderer, where those globals exist.
 */
function paintedBackground(page: Page, surface: 'canvas' | 'sidebar'): Promise<string> {
  return page.evaluate<string>(
    `getComputedStyle(document.querySelector('[data-prism-surface="${surface}"]')).backgroundColor`,
  )
}

async function openAppearance(page: Page): Promise<void> {
  await page.getByText('Your account').click()
  await page.getByRole('menuitem', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible()
}

/**
 * The window's OWN background colour — what shows in a resize seam before the renderer
 * repaints. It is main-side state, so it is read from the main process, not the DOM:
 * the renderer reports its palette over `theme:palette` and main paints the quadrant's
 * canvas. A mismatch is the 1-frame wrong-colour strip this asserts against.
 */
async function windowBackground(app: ElectronApplication): Promise<string> {
  const hex = await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    return win ? win.getBackgroundColor() : ''
  })
  const [r, g, b] = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16))
  return `rgb(${r}, ${g}, ${b})`
}

/** The family's settings-tile label (the button's accessible name). */
const FAMILY_LABEL = { obsidian: 'Obsidian', titanium: 'Titanium', warm: 'Warm' } as const

test('first launch boots obsidian/dark, and all six quadrants switch live and persist', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'vibe-mistro-prism-e2e-'))
  const first = await launch(userData)
  try {
    // No theme.json, no palette key: the flagship quadrant, not the OS appearance.
    await expect(first.page.locator('html')).toHaveAttribute('data-palette', 'obsidian')
    await expect(first.page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect.poll(() => paintedBackground(first.page, 'canvas')).toBe(QUADRANTS.obsidian.dark[0])
    await expect.poll(() => paintedBackground(first.page, 'sidebar')).toBe(QUADRANTS.obsidian.dark[1])

    await openAppearance(first.page)

    // Every family, at both resolutions — one click each, no reload in between.
    for (const family of ['obsidian', 'titanium', 'warm'] as const) {
      await first.page.getByRole('button', { name: FAMILY_LABEL[family] }).click()
      await expect(first.page.locator('html')).toHaveAttribute('data-palette', family)

      await first.page.getByRole('button', { name: 'Dark', exact: true }).click()
      await expect(first.page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await expect.poll(() => paintedBackground(first.page, 'canvas')).toBe(QUADRANTS[family].dark[0])
      await expect.poll(() => paintedBackground(first.page, 'sidebar')).toBe(QUADRANTS[family].dark[1])
      // The window BEHIND the renderer must be the same quadrant: this is the seam that
      // used to show a strip of obsidian on a titanium/warm window during a resize.
      await expect.poll(() => windowBackground(first.app)).toBe(QUADRANTS[family].dark[0])

      await first.page.getByRole('button', { name: 'Light', exact: true }).click()
      await expect(first.page.locator('html')).toHaveAttribute('data-theme', 'light')
      await expect.poll(() => paintedBackground(first.page, 'canvas')).toBe(QUADRANTS[family].light[0])
      await expect.poll(() => paintedBackground(first.page, 'sidebar')).toBe(QUADRANTS[family].light[1])
    }

    // Leave it on a non-default quadrant so the relaunch assertion means something.
    await first.page.getByRole('button', { name: 'Dark', exact: true }).click()
    await first.page.getByRole('button', { name: FAMILY_LABEL.warm }).click()
    await expect(first.page.locator('html')).toHaveAttribute('data-palette', 'warm')
  } finally {
    await first.app.close()
  }

  const relaunched = await launch(userData)
  try {
    await expect(relaunched.page.locator('html')).toHaveAttribute('data-palette', 'warm')
    await expect(relaunched.page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect.poll(() => paintedBackground(relaunched.page, 'canvas')).toBe(QUADRANTS.warm.dark[0])
  } finally {
    await relaunched.app.close()
  }
})
