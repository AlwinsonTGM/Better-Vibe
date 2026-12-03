import { createHash } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { assertBuilt, fakeAgentEnv, launch, launchAsApp, seedProfile } from './launch'

/**
 * The README gallery (U3, #29): the stills are COMMITTED under
 * `docs/screenshots/` and the root README embeds them. Unlike `v3-capture.spec.ts`
 * this is not a scratch folder for a vision pass — the files are part of the
 * repository, so the run must be repeatable: a fixed window size (`launch`'s
 * `WINDOW`), reduced motion emulated for the whole run (one settled pose, no
 * entrance mid-flight), the scripted fake agent as the only session, and a seeded
 * profile so the sidebar carries stable text.
 *
 * Captured on Windows and committed from there — the same
 * machine-local convention `playwright.config.ts` documents for the baselines.
 * Re-capture with `bun run build && bunx playwright test readme-capture`.
 *
 * Two tests, because the update chip needs a different launch:
 * 1. every still of the app itself (hero, light palette, split view, the two
 *    composer panels, the vial);
 * 2. the update chip, which only renders once a download is ready — driven through
 *    the mock-feed seam (`VIBE_MISTRO_UPDATE_URL` + a stub generic feed on
 *    localhost) and started by app directory so the updater sees the product
 *    version. The feed is a throwaway `node:http` server in-process, and the staged
 *    download is deleted before the app quits so quitting never tries to install it.
 */

const STILLS = resolve(import.meta.dirname, '../../../docs/screenshots')
const FAKE_ENV = fakeAgentEnv()

test.beforeAll(async () => {
  assertBuilt()
  await mkdir(STILLS, { recursive: true })
})

test('capture the app stills', async () => {
  // Time is FROZEN for the gallery, like the smoke baselines: the hero greets by
  // time of day, so an unfrozen capture silently rewrites the committed still
  // whenever someone re-captures in another time band. One pinned late-night
  // instant (matching the smoke baselines, and the reference screen the hero was
  // modeled on) keeps the set reproducible; the seeded metadata is relative to
  // the same instant so the "5m"/"now" labels stay stable too.
  const FIXED_NOW = Date.parse('2026-12-03T23:04:00')
  const userData = await seedProfile({ thread: false, now: FIXED_NOW })
  const { app, page } = await launch(userData, FAKE_ENV)
  try {
    await page.clock.setFixedTime(FIXED_NOW)
    await page.reload()
    await page.emulateMedia({ reducedMotion: 'reduce' })

    // The new-chat hero (the liquid-glass wave's flagship frame): the cold open of a
    // seeded app — the glass Mistral mark over the palette's aurora, the time-of-day
    // greeting, and the composer that starts the chat right away (⏎ sends).
    await expect(page.getByRole('textbox', { name: 'Start a new chat' })).toBeVisible()
    await page.screenshot({ path: resolve(STILLS, '00-new-chat-hero.png') })

    // The flagship conversation: one scripted turn, settled (the reply is on screen
    // and the turn's own Stop control is gone).
    await page.locator('aside').first().getByText('seeded-project').hover()
    await page.getByLabel('New thread in seeded-project').click()
    await expect(page.getByText('connected')).toBeVisible()
    const composer = page.getByRole('textbox', { name: 'Ask anything…' })
    await composer.fill('Hello fake agent')
    await page.getByLabel('Send message').click()
    await expect(page.getByText('pin it to the pixel')).toBeVisible()
    await expect(page.getByLabel('Stop turn')).toBeHidden()
    await page.screenshot({ path: resolve(STILLS, '01-hero-obsidian-dark.png') })

    // The vial composition: a clip over the tube, the pixel companion and the
    // composer, so the water level reads against the surface it measures. Taken here,
    // right after the turn, because the reading is the SESSION's: it exists only while
    // the report from that turn is live, and the watermark is the point of the still.
    const vial = page.locator('[data-vial]')
    await expect(vial).toBeVisible()
    // `session` is the donor's own word for "the agent reported a window" — with
    // `model-max` the tube is dry because nothing has been measured yet.
    await expect(vial).toHaveAttribute('data-vial-window-source', 'session')
    // The crop is the union of two measured boxes — the tube's row and the composer
    // card's own bottom-right corner (its Send control) — so it frames the vial against
    // the surface it measures without naming any CSS class. Mechanical, no judgement.
    const vialBox = await vial.boundingBox()
    const sendBox = await page.getByLabel('Send message').boundingBox()
    if (!vialBox || !sendBox) throw new Error('vial or composer was not laid out')
    const pad = 20
    const left = Math.max(0, Math.min(vialBox.x, sendBox.x) - pad)
    const top = Math.max(0, vialBox.y - pad)
    const right = Math.min(1400, sendBox.x + sendBox.width + pad)
    const bottom = Math.min(900, sendBox.y + sendBox.height + pad)
    await page.screenshot({
      path: resolve(STILLS, '07-context-vial.png'),
      clip: { x: left, y: top, width: right - left, height: bottom - top },
    })
    console.log(
      `[readme-capture] vial fill=${await vial.getAttribute('data-vial-fill')} window=${await vial.getAttribute('data-vial-window-source')} text=${JSON.stringify(await vial.innerText())}`,
    )

    // The context stage (1.2.0): the vial and the pet dragged out of the flow into a
    // floating glass panel — the toggle (its collapsed reading) and the pin (back to
    // the docked spot) both visible on the pill. Full-window still, like the hero
    // gallery's other frames; taken while the post-turn reading is live so the water
    // level reads.
    const stage = page.locator('[data-context-stage]')
    const stageBox = await stage.boundingBox()
    if (!stageBox) throw new Error('context stage was not laid out')
    await page.mouse.move(stageBox.x + 20, stageBox.y + 20)
    await page.mouse.down()
    await page.mouse.move(stageBox.x + 240, stageBox.y - 200, { steps: 10 })
    await page.mouse.up()
    await expect(stage).toHaveAttribute('data-stage-mode', 'floating')
    await page.screenshot({ path: resolve(STILLS, '08-context-stage.png') })
    // Back to the docked spot — the remaining stills pin the default layout.
    await stage.getByRole('button', { name: 'Return the context vial above the composer' }).click()
    await expect(stage).toHaveAttribute('data-stage-mode', 'docked')

    // Split view: the second column and the draggable divider between them.
    await page.getByLabel('Split view').click()
    await expect(page.locator('[data-pane-slot]')).toHaveCount(2)
    await page.screenshot({ path: resolve(STILLS, '03-split-view.png') })

    // Back to one column for the panels at full composer width (the toggle relabels).
    await page.getByLabel('Merge panes').click()
    await expect(page.locator('[data-pane-slot]')).toHaveCount(1)

    await page.getByLabel('Model', { exact: true }).click()
    await expect(page.getByRole('listbox', { name: 'Model' })).toBeVisible()
    await page.screenshot({ path: resolve(STILLS, '04-model-dropdown.png') })
    await page.keyboard.press('Escape')

    await page.getByLabel('Reasoning effort', { exact: true }).click()
    await expect(page.getByRole('listbox', { name: 'Reasoning effort' })).toBeVisible()
    await page.screenshot({ path: resolve(STILLS, '05-effort-control.png') })
    await page.keyboard.press('Escape')

    // The light palette, then back to the conversation for its frame. Obsidian light is
    // "Daylight Crystal"; the palette is a root attribute, so Settings is the only place
    // to change it and one Back returns to the shell.
    await page.getByText('Your account').click()
    await page.getByRole('menuitem', { name: 'Settings' }).click()
    await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible()
    await page.getByRole('button', { name: 'Obsidian' }).click()
    await page.getByRole('button', { name: 'Light', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'obsidian')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    // Two "Back" affordances exist (the chrome bar's history button and the settings
    // panel's own); this one is the panel's, inside <main>.
    await page.getByRole('main').getByRole('button', { name: 'Back' }).click()
    // Select the conversation explicitly rather than trusting what closing the panel
    // restores: the palette switch re-keys the shell, and the empty draft tab is one
    // click away from being the selected one.
    await page.getByRole('tab', { name: 'Fake deterministic thread' }).click()
    await expect(page.getByText('pin it to the pixel')).toBeVisible()
    await page.screenshot({ path: resolve(STILLS, '02-light-daylight-crystal.png') })
  } finally {
    await app.close()
  }
})

test('capture the update chip against a stub feed', async () => {
  test.setTimeout(120_000)
  const feed = await serveStubFeed()
  const userData = await seedProfile({ thread: false })
  const { app, page } = await launchAsApp(userData, {
    ...FAKE_ENV,
    VIBE_MISTRO_UPDATE_URL: feed.url,
  })
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    // The chip is passive: nothing until main's download has finished and
    // `app-update:status` says `ready`.
    const chip = page.locator('[data-prism-update-chip]')
    await chip.waitFor({ state: 'visible', timeout: 90_000 })
    await expect(chip).toContainText('Update ready')
    await page.screenshot({ path: resolve(STILLS, '06-update-chip.png') })

    // The staged download lives in the updater cache OUTSIDE the throwaway profile.
    // Drop it before quitting: `autoInstallOnAppQuit` would otherwise try to run it,
    // and a committed spec has no business installing anything on the machine it runs
    // on (the real install is a user's click, or the integrator's live-feed check).
    await rm(join(updaterCacheBase(), 'better-vibe-mock-feed'), { recursive: true, force: true })
  } finally {
    await app.close()
    await feed.close()
  }
})

/**
 * electron-updater's own cache base — `getAppCacheDir` in its `AppAdapter`:
 * `%LOCALAPPDATA%` on Windows, `~/Library/Caches` on macOS, `$XDG_CACHE_HOME` (else
 * `~/.cache`) elsewhere. Electron exposes no `getPath('cache')`, so the rule is mirrored
 * here rather than asked for.
 */
function updaterCacheBase(): string {
  const home = homedir()
  if (process.platform === 'win32') return process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local')
  if (process.platform === 'darwin') return join(home, 'Library', 'Caches')
  return process.env.XDG_CACHE_HOME ?? join(home, '.cache')
}

/**
 * A stub generic feed: `latest.yml` claiming the next patch release, plus a
 * deterministic payload whose sha512 and size the yml declares (electron-updater
 * verifies both). One patch above the product version is enough for the updater to
 * see an update — the payload is never executed.
 */
async function serveStubFeed(): Promise<{ url: string; close: () => Promise<void> }> {
  // The feed's version must always be NEWER than the app under test, or
  // electron-updater reads it as a downgrade and never stages the download. It
  // is derived from the app's own package version (one patch bump) so a future
  // version bump can't silently rot the mock feed — a 1.0.1 literal did exactly
  // that when the app moved to 1.1.0.
  const appPackage = JSON.parse(
    await readFile(resolve(import.meta.dirname, '../package.json'), 'utf8'),
  ) as { version: string }
  const [major = 1, minor = 0, patch = 0] = appPackage.version.split('.').map(Number)
  const feedVersion = `${major}.${minor}.${patch + 1}`
  const payload = Buffer.from('better-vibe mock-feed payload\n'.repeat(64))
  const sha512 = createHash('sha512').update(payload).digest('base64')
  const latestYml = [
    `version: ${feedVersion}`,
    'files:',
    '  - url: Better-Vibe-x64.exe',
    `    sha512: ${sha512}`,
    `    size: ${payload.length}`,
    'path: Better-Vibe-x64.exe',
    `sha512: ${sha512}`,
    "releaseDate: '2026-12-02T00:00:00.000Z'",
    '',
  ].join('\n')

  const server: Server = createServer((request, response) => {
    const name = (request.url ?? '/').replace(/^\//, '').split('?')[0] || 'latest.yml'
    if (name === 'latest.yml') {
      response.writeHead(200, { 'content-type': 'text/yaml' }).end(latestYml)
      return
    }
    if (name === 'Better-Vibe-x64.exe') {
      response.writeHead(200, { 'content-type': 'application/octet-stream' }).end(payload)
      return
    }
    // The differential probe asks for a `.blockmap` first; 404 makes the updater
    // fall back to a full download, which is the path being exercised.
    response.writeHead(404).end('not found')
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
  }
}
