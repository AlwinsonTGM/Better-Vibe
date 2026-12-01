import { ipcMain } from 'electron'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { IPC, type ModelCatalogListResult } from '../../shared/ipc'
import { getShellEnv } from '../shell-env'
import { mergeModelCatalog } from './model-catalog'

/**
 * The model-catalogue IPC handler (T3): the periodic picker's tile captions. No
 * agent involved and no session touched — both files are Vibe-owned on-disk state
 * main reads itself, so the picker's captions cost a warm agent nothing.
 *
 * Best-effort by construction: a file that is absent (a fresh install has no cache
 * yet) or unreadable yields an empty string, and the merge then contributes only what
 * the other file said. Never rejects — the renderer treats this as a nicety, and a
 * failed caption must not break picking a model.
 */
export function registerModelCatalogIpc(): void {
  ipcMain.handle(IPC.modelCatalogList, async (): Promise<ModelCatalogListResult> => {
    // VIBE_HOME first, exactly like the agent's own resolution (skill-dirs pattern).
    const vibeHome = getShellEnv().VIBE_HOME || join(homedir(), '.vibe')
    const [configToml, catalogCacheJson] = await Promise.all([
      readTextFile(join(vibeHome, 'config.toml')),
      readTextFile(join(vibeHome, 'model_catalog_cache.json')),
    ])
    return { entries: mergeModelCatalog({ configToml, catalogCacheJson }) }
  })
}

/** Read a UTF-8 file, or null when it is missing/not readable (never throws). */
async function readTextFile(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}
