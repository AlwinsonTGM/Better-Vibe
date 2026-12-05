import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { assertBuilt, fakeAgentEnv, launch, seedProfile } from './launch'

/**
 * Liquid-glass wave stills for the GLM 5.3 Flash vision pass — AND the E2E
 * proof of the hero's "chat right away" flow. The redesigned new-chat screen is
 * captured at rest and mid-composition, then one Enter drives the whole
 * handoff: hero submit → idle Workspace connects → the first-prompt stash
 * promotes onto the connect-landed thread → the Conversation sends it → the
 * deterministic fake reply streams back. If that chain breaks anywhere, this
 * spec fails rather than merely photographing the pieces.
 *
 * NOT a baseline suite: every frame is saved with `page.screenshot` into
 * `_research/glass-screenshots/` (the v3 run's precedent) and never compared.
 * Reduced motion is emulated so no entrance animation is mid-flight.
 */

const STILLS = resolve(import.meta.dirname, '../../../_research/glass-screenshots')
const FAKE_ENV = fakeAgentEnv()

test.beforeAll(() => {
  assertBuilt()
})

test('glass hero: chat right away, from cold open to first reply', async () => {
  await mkdir(STILLS, { recursive: true })
  const userData = await seedProfile({ thread: false })
  const { app, page } = await launch(userData, FAKE_ENV)
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })

    // The cold open IS the session stage: glass Mistral mark, the reference's
    // greeting line with its live chips, and the composer front and center —
    // before any thread or connection. Scoped to the stage: the ACP preload
    // keeps the connected Workspace's own composer mounted (hidden) behind it.
    const stage = page.locator('[data-session-stage]')
    // The stage's composer is the session bar's own Composer now: its empty-thread
    // placeholder ("Ask anything…") is the accessible name, like a draft thread's.
    const hero = stage.getByRole('textbox', { name: 'Ask anything…' })
    await expect(hero).toBeVisible()
    await expect(page.getByText(/let.s start a/)).toBeVisible()
    // The session-host chip (the reference's "local session" placement) and the
    // project chip naming the target Workspace, both inside the headline.
    await expect(stage.getByRole('button', { name: 'Select session host' })).toBeVisible()
    await expect(stage.getByRole('button', { name: 'Select project' })).toBeVisible()
    // The project chip names the Workspace the thread will start in (scoped
    // to main + exact: the sidebar row says it too).
    await expect(
      page.getByRole('main').getByText('seeded-project', { exact: true }),
    ).toBeVisible()
    await page.screenshot({ path: resolve(STILLS, 'hero-idle.png') })

    // Mid-composition: the send action wakes up with text in the box.
    await hero.fill('Hello fake agent')
    await expect(stage.getByLabel('Send message')).toBeEnabled()
    await page.screenshot({ path: resolve(STILLS, 'hero-typed.png') })

    // ⏎ sends straight from the hero. No thread exists yet: the Workspace
    // connects, the stash promotes, and the opening turn runs — chat, right away.
    await hero.press('Enter')
    await expect(page.getByText('pin it to the pixel')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('Hello fake agent').first()).toBeVisible()
    await page.screenshot({ path: resolve(STILLS, 'hero-first-turn.png') })
  } finally {
    await app.close()
  }
})
