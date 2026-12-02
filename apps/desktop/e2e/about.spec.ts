import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { assertBuilt, launch } from './launch'

test.beforeAll(() => {
  assertBuilt()
})

/**
 * Settings → About (V4, U2 / issue #28): the app states its own identity, and the version
 * it states is MAIN's — `app.getVersion()` over the `app-info:get` channel, through the
 * preload bridge. So the assertion compares the DOM against `app.getVersion()` read live,
 * never against a literal: this harness launches `out/main/index.js` directly, where
 * Electron resolves no application package.json and reports its own version, while the
 * packaged bundle reports the artifact's (1.0.0 — checked against `dist/win-unpacked`).
 */
test('Settings → About shows main’s version, the licence and the trademark line', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'vibe-mistro-about-e2e-'))
  const { app, page } = await launch(userData)
  try {
    await page.getByText('Your account').click()
    await page.getByRole('menuitem', { name: 'Settings' }).click()
    await expect(page.getByRole('heading', { name: 'About' })).toBeVisible()

    const version = await app.evaluate(({ app: electronApp }) => electronApp.getVersion())
    await expect(page.getByText(`Better-Vibe ${version}`)).toBeVisible()
    await expect(page.getByText('GPL-3.0', { exact: true })).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'github.com/AlwinsonTGM/Better-Vibe' }),
    ).toHaveAttribute('href', 'https://github.com/AlwinsonTGM/Better-Vibe')
    await expect(page.getByText('Not affiliated with Mistral AI.', { exact: false })).toBeVisible()
    await expect(
      page.getByText('License and third-party notices ship with the app', { exact: false }),
    ).toBeVisible()
  } finally {
    await app.close()
  }
})
