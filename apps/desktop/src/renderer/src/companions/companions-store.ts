/**
 * Companion species store — which pixel pet idles above the composer (V4).
 *
 * Like the Prism palette family (`theme/palette-store.ts`) and the composer drafts, the
 * CHOICE is renderer-only display state: no main-process preference, no file of its own, just
 * a `localStorage` key. The module is split the same way — a pure read/write pair over an
 * INJECTED storage seam (so tests pass a fake and render code passes `window.localStorage`),
 * plus the live subscribed value the strip and the settings control both read.
 *
 * The default is the whale: the DeepSeek mascot this stack already references, and the
 * donor's own water-spout pet — the one species whose `busy` pose has a tell of its own.
 */

import { useSyncExternalStore } from 'react'
import { SPECIES_DEF, SPECIES_ORDER, type SpeciesId } from './pixel-art'

/** The single localStorage key holding the chosen species. */
export const COMPANION_SPECIES_STORAGE_KEY = 'better-vibe:companion-species:v1'

/** The slice of the Web Storage API we depend on — `window.localStorage` satisfies it. */
export interface CompanionStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const DEFAULT_SPECIES: SpeciesId = 'whale'

/** A stored value is a species only when it is exactly one of the four ids. */
export function isSpeciesId(value: unknown): value is SpeciesId {
  return typeof value === 'string' && (SPECIES_ORDER as readonly string[]).includes(value)
}

/** A stored value parsed to a species, defaulting on an absent or tampered value. */
export function parseSpecies(raw: string | null): SpeciesId {
  return isSpeciesId(raw) ? raw : DEFAULT_SPECIES
}

/** Read the persisted species, defaulting when the store is absent or broken. */
export function readSpecies(storage: CompanionStorage | null): SpeciesId {
  if (!storage) return DEFAULT_SPECIES
  try {
    return parseSpecies(storage.getItem(COMPANION_SPECIES_STORAGE_KEY))
  } catch (error) {
    console.error('[companions] failed to read species:', error)
    return DEFAULT_SPECIES
  }
}

/** Persist the species; best-effort so a storage failure never blocks a live switch. */
export function writeSpecies(storage: CompanionStorage | null, species: SpeciesId): void {
  if (!storage) return
  try {
    storage.setItem(COMPANION_SPECIES_STORAGE_KEY, species)
  } catch (error) {
    console.error('[companions] failed to persist species:', error)
  }
}

/** `window.localStorage`, or null where there is no window (tests, SSR). */
function hostStorage(): CompanionStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    // A hardened/partitioned renderer can throw on the accessor itself.
    return null
  }
}

const listeners = new Set<() => void>()

/** The live species. Lazily seeded from storage on first read. */
let current: SpeciesId | null = null

export function getCompanionSpecies(): SpeciesId {
  if (current === null) current = readSpecies(hostStorage())
  return current
}

export function subscribeCompanionSpecies(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Switch species: repaint every subscriber and persist the choice. */
export function setCompanionSpecies(storage: CompanionStorage | null, species: SpeciesId): void {
  current = species
  writeSpecies(storage, species)
  for (const listener of listeners) listener()
}

/** The live species in React — the strip and the settings control both read it this way. */
export function useCompanionSpecies(): SpeciesId {
  return useSyncExternalStore(subscribeCompanionSpecies, getCompanionSpecies)
}

/** One species, as the settings control needs it. */export interface SpeciesOption {
  id: SpeciesId
  label: string
  /** One line on the species' character, for the caption under the switcher. */
  character: string
}

export const SPECIES_OPTIONS: readonly SpeciesOption[] = [
  { id: 'whale', label: 'Whale', character: 'DeepSeek whale — spouts when it works.' },
  { id: 'cat', label: 'Cat', character: 'Gemini cat — slowest tail, longest stares.' },
  { id: 'dragon', label: 'Dragon', character: 'GPT dragon — leans, twitches, hovers.' },
  { id: 'clawd', label: 'Clawd', character: 'Claude clawd — the donor grammar’s original.' },
] as const

export function speciesOption(id: SpeciesId): SpeciesOption {
  return SPECIES_OPTIONS.find((option) => option.id === id) ?? (SPECIES_OPTIONS[0] as SpeciesOption)
}

/** The label the settings control and the strip's tooltip show. */
export function speciesLabel(id: SpeciesId): string {
  return SPECIES_DEF[id].label
}
