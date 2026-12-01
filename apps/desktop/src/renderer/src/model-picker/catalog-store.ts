import { useSyncExternalStore } from 'react'
import type { ModelCatalogEntry } from '../../../shared/ipc'

/**
 * The on-disk model catalogue, fetched once per app session (and retried after a
 * failure) and shared by everything that needs a model's raw context window (T3's
 * picker captions, T2's vial fallback).
 *
 * Two consumers is one too many for a `useEffect`-and-`useState` fetch in each: the
 * picker would refetch per composer (drafts included) and the vial would have its own
 * copy, so the two could caption the same model differently. One request, one store.
 *
 * Failure is not an error state: the catalogue only ENRICHES what the session
 * advertises, so a failed read yields `[]` — no captions, no fallback window, and a
 * list that still picks. A SUCCESS is memoized for the process lifetime (a model added
 * to `config.toml` mid-session gets its caption on the next launch); a FAILURE is not
 * memoized, so the next mount retries instead of pinning `[]` until restart.
 */

let entries: ModelCatalogEntry[] = []
let request: Promise<ModelCatalogEntry[]> | null = null
const listeners = new Set<() => void>()

/** Fetch once, share the in-flight promise, and never reject. */
export function loadModelCatalog(): Promise<ModelCatalogEntry[]> {
  if (!request) {
    request = window.api
      .modelCatalogList()
      .then((result) => {
        entries = result.entries
        for (const listener of listeners) listener()
        return entries
      })
      .catch(() => {
        // Let the next mount retry: a transient IPC failure at startup would otherwise
        // pin an empty catalogue for the whole session (no captions, no window label).
        request = null
        return entries
      })
  }
  return request
}

export function getModelCatalog(): ModelCatalogEntry[] {
  return entries
}

export function subscribeModelCatalog(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The catalogue as a hook: `[]` until the (single) read lands, then stable. */
export function useModelCatalog(): ModelCatalogEntry[] {
  return useSyncExternalStore(subscribeModelCatalog, getModelCatalog)
}
