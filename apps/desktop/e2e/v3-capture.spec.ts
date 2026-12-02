import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { assertBuilt, fakeAgentEnv, launch, seedProfile } from './launch'

/**
 * v3 capture stills for the GLM 5.3 Flash vision pass (I1, #25). NOT a baseline suite:
 * every frame is saved with `page.screenshot` into `_research/v3-screenshots/` (the v2
 * run's precedent) and never compared. The vision pass judges: the light quadrants'
 * NEW scrollbar thumb ladder (the v2 residue GLM itself asked to be a shade darker),
 * the split view's new drag seam, the dropdown/effort panels' settled row cascade, and
 * that nothing regressed across the quadrants.
 *
 * Reduced motion is emulated for the whole run so the pixel companions hold one pose
 * and no entrance animation is mid-flight — the stills pin settled states.
 */

const STILLS = resolve(import.meta.dirname, '../../../_research/v3-screenshots')
const FAKE_ENV = fakeAgentEnv()

test.beforeAll(() => {
  assertBuilt()
})

test('capture v3 stills for the vision pass', async () => {
  await mkdir(STILLS, { recursive: true })
  const userData = await seedProfile({ thread: false })
  const { app, page } = await launch(userData, FAKE_ENV)
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })

    // A settled conversation on the flagship quadrant, then a split with one turn done
    // so both columns hold real content and the new drag seam is on screen.
    await page.locator('aside').first().getByText('seeded-project').hover()
    await page.getByLabel('New thread in seeded-project').click()
    await expect(page.getByText('connected')).toBeVisible()
    const composer = page.getByRole('textbox', { name: 'Ask anything…' })
    await composer.fill('Hello fake agent')
    await page.getByLabel('Send message').click()
    await expect(page.getByText('pin it to the pixel')).toBeVisible()
    await expect(page.getByLabel('Stop turn')).toBeHidden()
    await page.screenshot({ path: resolve(STILLS, 'conversation-obsidian-dark.png') })

    await page.getByLabel('Split view').click()
    await expect(page.locator('[data-pane-slot]')).toHaveCount(2)
    await page.screenshot({ path: resolve(STILLS, 'split-divider.png') })

    // Back to one column for the panels at full composer width (the toggle relabels).
    await page.getByLabel('Merge panes').click()
    await expect(page.locator('[data-pane-slot]')).toHaveCount(1)
    await page.getByLabel('Model', { exact: true }).click()
    await expect(page.getByRole('listbox', { name: 'Model' })).toBeVisible()
    await page.screenshot({ path: resolve(STILLS, 'model-dropdown.png') })
    await page.keyboard.press('Escape')

    await page.getByLabel('Reasoning effort', { exact: true }).click()
    await expect(page.getByRole('listbox', { name: 'Reasoning effort' })).toBeVisible()
    await page.screenshot({ path: resolve(STILLS, 'effort-panel.png') })
    await page.keyboard.press('Escape')

    // Settings — the pane whose gutter v2 themed. One still per LIGHT quadrant so the
    // new thumb ladder is on screen (the residue: the light thumb read mid-gray).
    await page.getByText('Your account').click()
    await page.getByRole('menuitem', { name: 'Settings' }).click()
    await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible()
    const families = [
      { id: 'obsidian', label: 'Obsidian', still: 'settings-daylight-crystal.png' },
      { id: 'titanium', label: 'Titanium', still: 'settings-nebula-light.png' },
      { id: 'warm', label: 'Warm', still: 'settings-warm-alabaster.png' },
    ] as const
    for (const family of families) {
      await page.getByRole('button', { name: family.label }).click()
      await page.getByRole('button', { name: 'Light', exact: true }).click()
      await expect(page.locator('html')).toHaveAttribute('data-palette', family.id)
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
      await page.screenshot({ path: resolve(STILLS, family.still) })
    }
    await page.getByRole('button', { name: 'Dark', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.screenshot({ path: resolve(STILLS, 'settings-obsidian-dark.png') })
  } finally {
    await app.close()
  }
})
