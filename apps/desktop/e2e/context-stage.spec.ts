import { expect, test } from '@playwright/test'
import { assertBuilt, fakeAgentEnv, launch, seedProfile } from './launch'

/**
 * The context stage (V5, prism-v2): the vial and the pixel companion as one
 * toggleable unit docked above the composer. Behaviour suite (no screenshots —
 * the vial's water and the pet's tick are already pinned by the live suite's
 * reduced-motion trick, and this spec is about the collapse state, not pixels):
 *
 * - docked by default, carrying the SAME per-pane `[data-vial]` / `[data-companion]`
 *   the live suite counts on;
 * - the toggle on the stage collapses the big tube to the one-line reading (and the
 *   WebGL canvas unmounts with it), expand restores it.
 *
 * The floating placement (drag-to-undock, per-slot persisted spot, pin to return)
 * was removed from the product; this suite no longer covers it.
 */

const FAKE_ENV = fakeAgentEnv()

test.beforeAll(() => {
  assertBuilt()
})

/** Connect by starting a thread in the seeded project, then wait for the stage to land. */
async function connect(page: import('@playwright/test').Page): Promise<import('@playwright/test').Locator> {
  await page.locator('aside').first().getByText('seeded-project').hover()
  await page.getByLabel('New thread in seeded-project').click()
  await expect(page.getByText('connected')).toBeVisible()
  // Exactly ONE stage: the hero's conversation keeps its own stage mounted (inert)
  // through the pane transition after connect, so an unscoped locator can briefly
  // resolve two of everything. Waiting for the count is the honest handshake.
  const stage = page.locator('[data-context-stage]')
  await expect(stage).toHaveCount(1)
  await expect(stage).toBeVisible()
  return stage
}

test('context stage: docked by default, the toggle collapses and expands the reading', async () => {
  const userData = await seedProfile({ thread: false })
  const { app, page } = await launch(userData, FAKE_ENV)
  try {
    const stage = await connect(page)

    // Docked by default: the full tube (its canvas) and the pet (its canvas).
    await expect(stage).not.toHaveAttribute('data-stage-collapsed', 'true')
    await expect(stage.locator('[data-vial]')).toBeVisible()
    await expect(stage.locator('[data-companion]')).toBeVisible()
    await expect(stage.locator('canvas')).toHaveCount(2)

    // The toggle ON the big context: collapse to the one-line reading. The tube's
    // canvas unmounts with it — only the pet's canvas remains. (getByRole, not
    // getByLabel: a glisse glass button grows an inert, aria-hidden UNDERSTUDY clone
    // for its lift animation, and the clone keeps the aria-label — role matching
    // ignores it, label matching does not.)
    await stage.getByRole('button', { name: 'Collapse the context vial to one line' }).click()
    await expect(stage).toHaveAttribute('data-stage-collapsed', 'true')
    await expect(stage.locator('[data-vial-mode="compact"]')).toBeVisible()
    await expect(stage.locator('canvas')).toHaveCount(1)
    // The compact reading keeps the e2e-visible vial facts.
    await expect(stage.locator('[data-vial]')).toHaveCount(1)

    // And back: the big tube returns.
    await stage.getByRole('button', { name: 'Expand the context vial' }).click()
    await expect(stage).not.toHaveAttribute('data-stage-collapsed', 'true')
    await expect(stage.locator('canvas')).toHaveCount(2)
  } finally {
    await app.close()
  }
})
