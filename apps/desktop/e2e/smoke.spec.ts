import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { assertBuilt, launch, seedProfile } from './launch'

/**
 * Visual smoke suite (slice 1): launch the BUILT app against a throwaway
 * userData profile and pin the cold UI states with screenshots — the layer the
 * vitest suite deliberately can't see (pure modules, node env, no DOM). This is
 * the net for the layout-regression class of bug: composer not pinned, control
 * rows overflowing, the side panel not stretching.
 *
 * Deliberately NO agent interaction here: nothing clicks a Workspace or Thread
 * row, so no `vibe-acp` is ever spawned and the suite runs the same on a
 * machine without Vibe installed. The LIVE states run against the scripted
 * fake agent in `live.spec.ts` (slice 2).
 *
 * TIME IS FROZEN. The new-chat hero greets by time of day ("Late night" /
 * "Good morning" / …), so a baseline pair captured at 1 a.m. fails at 10 a.m.
 * on ~340 pixels of greeting text. Both tests pin the renderer's clock
 * (`page.clock.setFixedTime`) and seed the profile's metadata against the same
 * instant, which also pins the "5m"/"now" relative labels: one fixed
 * wall-clock moment, one stable baseline, forever.
 */

/** The pinned instant for these baselines: late night, matching their look. */
const FIXED_NOW = Date.parse('2026-12-03T23:04:00')

test.beforeAll(() => {
  assertBuilt()
})

test('first run: shell chrome + empty state render', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'vibe-mistro-e2e-'))
  const { app, page } = await launch(userData)
  try {
    // Freeze the renderer's Date, then reload so the greeting — computed at the
    // empty state's mount — is painted from the pinned hour.
    await page.clock.setFixedTime(FIXED_NOW)
    await page.reload()
    await expect(page.getByText('New chat')).toBeVisible()
    await expect(page.getByText('Projects')).toBeVisible()
    await expect(page).toHaveScreenshot('first-run.png')
  } finally {
    await app.close()
  }
})

test('seeded profile: sidebar lists the persisted Workspace and its Thread', async () => {
  const userData = await seedProfile({ thread: true, now: FIXED_NOW })
  const { app, page } = await launch(userData)
  try {
    await page.clock.setFixedTime(FIXED_NOW)
    await page.reload()
    await expect(page.locator('aside').first().getByText('seeded-project')).toBeVisible()
    // Expanding the project is SAFE: the header row is the fold trigger and
    // folding is peek-only — it never connects. But do NOT click the thread row
    // itself: since #203 that auto-continues, which would spawn a real
    // `vibe-acp` here.
    await page.locator('aside').first().getByText('seeded-project').click()
    await expect(page.getByText('Sum two numbers')).toBeVisible()
    // Settle: confirm the fold HOLDS open (a transient auto-wait pass right after
    // the click would mask a state reset re-collapsing the project).
    await page.waitForTimeout(300)
    await expect(page.getByText('Sum two numbers')).toBeVisible()
    await expect(page).toHaveScreenshot('seeded-sidebar.png')
  } finally {
    await app.close()
  }
})
