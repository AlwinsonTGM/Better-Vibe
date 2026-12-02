import { expect, test } from '@playwright/test'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assertBuilt, fakeAgentEnv, launch, seedProfile } from './launch'

/**
 * Model-pick restart persistence (v2's closing residue: "a model pick doesn't survive
 * restart"): a CONFIRMED pick on a live session is lifted to the per-Workspace
 * localStorage store (renderer `workspace-model-pick`), and every thread minted or
 * connected after a restart inherits it as standing INTENT — applied before the first
 * turn through the existing controlIntent path, never through a second one.
 *
 * The full round trip needs the BUILT app twice (the store is the renderer profile's
 * localStorage, which survives an app restart but not a test browser's), so this spec
 * launches, picks, closes, and relaunches the same seeded profile. Everything is
 * deterministic: the fake agent's model list is fixed, `session/set_model` /
 * `session/set_config_option` answer `{}`, and the turn text is pinned.
 */

const FAKE_ENV = fakeAgentEnv()

/**
 * The renderer store's localStorage key (WORKSPACE_MODEL_PICK_STORAGE_KEY). Hardcoded
 * rather than imported: the spec must not grow a build-path dependency on renderer
 * modules — the same reason the other specs pin the fake's ids as literals.
 */
const MODEL_PICK_STORAGE_KEY = 'vibe-mistro:workspace-model-pick:v1'

/** One line of the fake agent's JSONL request log (see `VIBE_MISTRO_FAKE_LOG_PATH`). */
interface FakeLogEntry {
  event: string
  method?: string | null
  sessionId?: string | null
}

/** Connect the seeded project via the sidebar ＋ — the flow the live smoke suite uses. */
async function connectDraft(page: import('@playwright/test').Page): Promise<void> {
  await page.locator('aside').first().getByText('seeded-project').hover()
  await page.getByLabel('New thread in seeded-project').click()
  await expect(page.getByText('connected')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Ask anything…' })).toBeVisible()
}

/** Run one deterministic turn and wait for it to settle (stop affordance gone). */
async function runTurn(page: import('@playwright/test').Page, text: string): Promise<void> {
  const composer = page.getByRole('textbox', { name: 'Ask anything…' })
  await composer.fill(text)
  await page.getByLabel('Send message').click()
  await expect(page.getByText('pin it to the pixel')).toBeVisible()
  await expect(page.getByLabel('Stop turn')).toBeHidden()
}

/** The fake's logged requests, oldest first; empty while the log file doesn't exist yet. */
async function readFakeLog(logPath: string): Promise<FakeLogEntry[]> {
  let text: string
  try {
    text = await readFile(logPath, 'utf8')
  } catch (error) {
    if ((error as { code?: string }).code === 'ENOENT') return []
    throw error
  }
  return text
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as FakeLogEntry)
}

test.beforeAll(() => assertBuilt())

test('model pick: a confirmed pick survives a restart and seeds the next draft', async () => {
  const userData = await seedProfile({ thread: false })

  // Launch 1: bind a session with a turn, then pick a different model on the LIVE
  // thread. A pick on an unbound draft only preselects (#75) — the persisted confirm
  // is the IPC'd `changeThreadConfig` path, so the turn must come first.
  const first = await launch(userData, FAKE_ENV)
  try {
    await connectDraft(first.page)
    await runTurn(first.page, 'Hello fake agent')

    // The fake's session advertises mistral-medium-3.5 as current — pin that the chip
    // really changes.
    await expect(first.page.getByTitle('Model: mistral-medium-3.5')).toBeVisible()
    await first.page.getByLabel('Model', { exact: true }).click()
    const listbox = first.page.getByRole('listbox', { name: 'Model' })
    await expect(listbox).toBeVisible()
    await listbox.getByRole('option', { name: /^devstral-small\b/ }).click()
    await expect(first.page.getByTitle('Model: devstral-small')).toBeVisible()

    // The pick is persisted only on the IPC CONFIRM (never on the optimistic update),
    // so poll the profile's localStorage until the store actually carries it — closing
    // on the chip alone could race the confirm's `.then`. (`Reflect.get`, not `window.`:
    // the spec typechecks under the node project, where the DOM global doesn't exist.)
    await expect
      .poll(async () =>
        first.page.evaluate(
          (key) => {
            const storage = Reflect.get(globalThis, 'localStorage') as {
              getItem(name: string): string | null
            }
            return storage.getItem(key)
          },
          MODEL_PICK_STORAGE_KEY,
        ),
      )
      .toContain('devstral-small')
  } finally {
    await first.app.close()
  }

  // Restart: the SAME profile, a fresh process. The connect-time thread mirrors its
  // live default session (the pick is standing INTENT, not yet a set value), so the
  // residue's acceptance test is the FIRST TURN: main must apply the seeded pick to
  // the bound session BEFORE prompting — the pick survives the restart precisely
  // because the next turn runs on it.
  const logPath = join(await mkdtemp(join(tmpdir(), 'vibe-mistro-model-pick-')), 'fake.jsonl')
  const second = await launch(userData, fakeAgentEnv({ VIBE_MISTRO_FAKE_LOG_PATH: logPath }))
  try {
    await connectDraft(second.page)
    await runTurn(second.page, 'Hello again')

    // The chip names what the session now runs: the inherited pick, applied at bind.
    await expect(second.page.getByTitle('Model: devstral-small')).toBeVisible()

    // And the wire proves the ORDER: exactly one model change, on the prompted
    // session, BEFORE its first prompt — the seeded intent riding the existing
    // pre-prompt apply, not a post-hoc repair.
    const log = await readFakeLog(logPath)
    const requests = log.filter((entry) => entry.event === 'request')
    const setModel = requests.filter((entry) => entry.method === 'session/set_model')
    expect(setModel).toHaveLength(1)
    const prompt = requests.find((entry) => entry.method === 'session/prompt')
    expect(prompt).toBeDefined()
    expect(setModel[0]?.sessionId).toBe(prompt?.sessionId ?? null)
    expect(requests.indexOf(setModel[0])).toBeLessThan(requests.indexOf(prompt as FakeLogEntry))
  } finally {
    await second.app.close()
  }
})

