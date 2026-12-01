/**
 * The periodic CATEGORISATION (T3): which chemical group a model's family lands in.
 *
 * The donor (`model-catalog.js`) walked Antigravity's own label grammar — its models
 * carry element names, so it matched them to slots by name and bucketed everything
 * else into "aux" groups (`flash`, `opus`, `claude-sonnet`, `gpt-oss`, …) paged six at
 * a time. Vibe's models carry no element names and come from several publishers, so
 * the same idea is re-derived here from what the ids actually say: a family rule per
 * group, chosen so the group's chemistry matches the model's character.
 *
 * Column = family, row = rank within it (see `placement.ts`). Only groups 13–18 are
 * used — the right-hand block, clear of the centre well.
 */

/** One model family, and the periodic group it occupies. */
export interface ModelFamily {
  key: string
  /** Column (group) number in the 18-wide table. */
  column: number
  /** Display label for the family, shown in the picker well. */
  label: string
  /** What the family means, for the well's caption. */
  blurb: string
}

const FAMILIES: Record<string, ModelFamily> = {
  // Carbon group: the flagship core — the donor's own lore for C is "Flagship Deep
  // Synthesis", the heaviest reasoning on offer.
  flagship: {
    key: 'flagship',
    column: 14,
    label: 'Flagship',
    blurb: 'Frontier reasoning — deepest, slowest',
  },
  // Boron group: the balanced generalists that sit one notch below the flagship.
  generalist: {
    key: 'generalist',
    column: 13,
    label: 'Generalist',
    blurb: 'Balanced everyday model',
  },
  // Nitrogen group: specialists we cannot place by name — still real reasoning cores.
  specialist: {
    key: 'specialist',
    column: 15,
    label: 'Specialist',
    blurb: 'No naming cue — grouped with the others',
  },
  // Oxygen group: the high-throughput models (O is the donor's "reactive" group; a
  // flash model is the reactive one — quick, cheap, churns tokens).
  fast: {
    key: 'fast',
    column: 16,
    label: 'High-throughput',
    blurb: 'Fast, cheap, built for volume',
  },
  // Halogen group: the reactive free radicals — the free tier and its variants.
  free: {
    key: 'free',
    column: 17,
    label: 'Free tier',
    blurb: 'Complimentary / rate-limited access',
  },
}

/** Family order used to lay the columns out and to break placement ties. */
export const FAMILY_ORDER = ['flagship', 'generalist', 'specialist', 'fast', 'free'] as const

/**
 * Classify a model by its id + display name. Rules are ordered — the FIRST match
 * wins, so `…-flash-vibe-free` lands in `free` (its defining constraint) rather than
 * in `fast`. Case- and separator-insensitive: the haystack is the id and name,
 * lowercased, with `_`/`.` folded to `-`.
 */
export function familyOf(modelId: string, displayName: string | null): ModelFamily {
  const hay = `${modelId} ${displayName ?? ''}`.toLowerCase().replace(/[_.]/g, '-')
  if (/\bfree\b|-free\b|\bfree-/.test(hay)) return FAMILIES.free
  if (/flash|turbo|mini|nano|tiny|lite|fast/.test(hay)) return FAMILIES.fast
  if (/large|flagship|opus|pro\b|max\b|frontier/.test(hay)) return FAMILIES.flagship
  if (/medium|balanced|general|-air\b|sonnet/.test(hay)) return FAMILIES.generalist
  return FAMILIES.specialist
}

/** The family a key names (for tests and callers holding a key, not a model). */
export function familyByKey(key: string): ModelFamily | null {
  return FAMILIES[key] ?? null
}
