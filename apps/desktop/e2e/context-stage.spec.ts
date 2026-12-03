import { expect, test } from '@playwright/test'
import { assertBuilt, fakeAgentEnv, launch, seedProfile } from './launch'

/**
 * The context stage (V5, prism-v2): the vial and the pixel companion as one draggable,
 * toggleable unit above the composer. Behaviour suite (no screenshots — the vial's water
 * and the pet's tick are already pinned by the live suite's reduced-motion trick, and
 * this spec is about placement state, not pixels):
 *
 * - docked by default, carrying the SAME per-pane `[data-vial]` / `[data-companion]`
 *   the live suite counts on;
 * - the toggle on the stage collapses the big tube to the one-line reading (and the
 *   WebGL canvas unmounts with it), expand restores it;
 * - a real pointer drag undocks the stage into a floating glass panel that MOVED, and
 *   the placement survives a full app relaunch (the per-slot localStorage record);
 * - the pin returns it home.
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

/** Read the page's localStorage — e2e typechecks without the DOM lib, so go through globalThis. */
function storageValue(key: string): string | null {
  const storage = Reflect.get(globalThis, 'localStorage') as { getItem(name: string): string | null } | undefined
  return storage?.getItem(key) ?? null
}

test('context stage: toggle collapses the big context, drag floats it, pin returns it', async () => {
  const userData = await seedProfile({ thread: false })
  const { app, page } = await launch(userData, FAKE_ENV)
  try {
    const stage = await connect(page)

    // Docked by default: the full tube (its canvas) and the pet (its canvas).
    await expect(stage).toHaveAttribute('data-stage-mode', 'docked')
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

    // A real drag undocks it: the stage follows the pointer and stays where it lands.
    const dockedBox = await stage.boundingBox()
    expect(dockedBox).not.toBeNull()
    await page.mouse.move(dockedBox!.x + 20, dockedBox!.y + 20)
    await page.mouse.down()
    await page.mouse.move(dockedBox!.x + 220, dockedBox!.y - 160, { steps: 8 })
    await page.mouse.up()
    await expect(stage).toHaveAttribute('data-stage-mode', 'floating')
    const floatingBox = await stage.boundingBox()
    expect(floatingBox).not.toBeNull()
    expect(floatingBox!.x).toBeGreaterThan(dockedBox!.x + 100)
    expect(floatingBox!.y).toBeLessThan(dockedBox!.y - 100)

    // The placement persists: a full relaunch of the SAME profile restores the float
    // at the same viewport spot (the floating stage is portaled to the body, so it is
    // viewport-fixed regardless of pane transforms).
    const persisted = await page.evaluate(storageValue, 'better-vibe:context-stage:v1:0')
    expect(persisted).not.toBeNull()
    await app.close()
    const relaunched = await launch(userData, FAKE_ENV)
    try {
      const restored = await connect(relaunched.page)
      await expect(restored).toHaveAttribute('data-stage-mode', 'floating')
      const restoredBox = await restored.boundingBox()
      expect(restoredBox).not.toBeNull()
      expect(Math.abs(restoredBox!.x - floatingBox!.x)).toBeLessThanOrEqual(1)
      expect(Math.abs(restoredBox!.y - floatingBox!.y)).toBeLessThanOrEqual(1)

      // The pin returns the stage home, and the persisted record goes back to docked.
      await restored.getByRole('button', { name: 'Return the context vial above the composer' }).click()
      await expect(restored).toHaveAttribute('data-stage-mode', 'docked')
      const docked = await relaunched.page.evaluate(storageValue, 'better-vibe:context-stage:v1:0')
      expect(JSON.parse(docked as string)).toEqual({ placement: null, collapsed: false })
    } finally {
      await relaunched.app.close()
    }
  } finally {
    // The relaunched branch closed its own app; this close is idempotent for the
    // already-closed first instance.
    if (app) await app.close().catch(() => {})
  }
})
