# Obsidian Prism NOTICE, carried with the ported pixel-mascot art

This file exists because `pixel-art.ts` in this directory carries art lifted from Obsidian
Prism (GPL-3.0-only): the pixel grammar, the four species' part frames, the species palettes
and the emotes/props their poses use. GPL-3.0 section 7(b) requires the NOTICE to travel with
the code, so this copy sits next to it. The repo-level obligations, the donor's `NOTICE`
verbatim in full, and the registry of every ported file live in `/THIRD_PARTY_NOTICES.md` and
`docs/licenses/obsidian-prism/` — including `MODIFICATIONS.md`, whose rows for
`pixel-art.ts` (art lifted) and `rig.ts` (rewritten) record this port.

## What was ported, and what was rewritten (GPL-3.0 sections 5(a), 7(c))

- **Source:** Obsidian Prism `dual-mascot-rig.js` (227,883 B) @ the donor revision pinned in
  `docs/licenses/obsidian-prism/`.
- **Modified:** 2026-12-01, by the Better-Vibe project (V4, branch `feature/prism-v2`).
- **`pixel-art.ts`** — the ART, extracted from the donor's own data structures:
  `CLAWD_PARTS` / `CAT_PARTS` / `DRAGON_PARTS` / `WHALE_PARTS` (as `SPECIES_PARTS`), `PALETTES`
  for those four species, the nine `SYMS` emotes the poses use, the three `whaleSpout` `PROPS`,
  the four `SPECIES_DEF` base phases, and the grammar constants (`PX = 3`, `TICK = 100 ms`,
  `CANVAS_W/H`, `GRID_OX/OY`). `drawPixelLayers` is the donor's `drawLayerSet` with the
  behaviour unchanged (transparent-cell skip, horizontal run merging); it is typed, the
  `colorResolver` hook is dropped, and the glyph data is emitted as string arrays rather than
  the donor's packed `SPRITE_ATLAS_RAW` so it is readable and reviewable.
- **`rig.ts`** — REWRITTEN, not ported. The donor's rig is host-coupled (per-model mascot
  roster, drag/ballistic physics, the mini-crab pile, a 100 ms `setInterval`, DOM measurement,
  Antigravity's streaming hooks, a 1,000-line `POSE_DSL` covering ~90 poses). This file keeps
  only the pose semantics of three of those poses — `idle`, `happy` and `wow` — against this
  app's three agent states (idle / streaming / waiting for approval), as pure functions of
  `(species, mood, tick)`. The `POSE_DSL`/`buildClipLayers` machinery, the props, the physics
  and the chroma-recolour cache are not carried over.
- **`CompanionStrip.tsx`, `CompanionControl.tsx`, `companions-store.ts`** — new host code, no
  donor lineage.
- **Not an official release:** this is a modified derivative, not Obsidian Prism, and is not
  endorsed by RMvdesi. Better-Vibe is not affiliated with Obsidian Prism, with Google LLC, or
  with Mistral AI. The "DeepSeek whale" is the donor's own name for its `w` species; the donor
  credits `wp3171216237/dsh-TUI` (MIT) for the pixel-whale and water-spout design.

For the full GPL-3.0 section 7 obligations — attribution, copyleft reciprocity and
non-endorsement — see `docs/licenses/obsidian-prism/NOTICE`.
