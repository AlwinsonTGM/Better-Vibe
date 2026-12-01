# Modifications to Obsidian Prism for Better-Vibe

Required by the `NOTICE` of **Obsidian Prism** §7(c): modified files and derivative
distributions must carry prominent notices stating that the files were changed and the
date of modification, and must not imply official status.

- **Upstream:** Obsidian Prism (黑曜棱镜) — <https://github.com/RMvdesi/obsidian-prism>
- **Copyright:** (C) 2026 RMvdesi
- **Licence:** GPL-3.0-only (see [`LICENSE`](./LICENSE) here, a verbatim copy)
- **Reused from:** commit `bf64fdc` (`release: v1.0.9-beta.2`)
- **Modifications made:** 2026-12-01
- **Modified by:** Better-Vibe (<https://github.com/AlwinsonTGM/Better-Vibe>), a
  separate GPL-3.0-only project. **Not** an official Obsidian Prism release, and not
  endorsed by RMvdesi or the Obsidian Prism project.

Carried unmodified per the upstream `NOTICE` §7(b): [`NOTICE`](./NOTICE),
[`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) and [`LICENSE`](./LICENSE) — the
last two include the MIT notices Obsidian Prism itself absorbs.

## Files derived from upstream code

| Better-Vibe file | Upstream source | Change |
|---|---|---|
| `apps/desktop/src/renderer/src/theme/prism-tokens.css` | `workbench/styles/v2-tokens.css` | Ported 2026-12-01. Re-scoped from `.ag-v2-stage[data-palette][data-theme]` onto `:root[data-palette][data-theme]`; every custom property namespaced `--bv-*` (leading `--ag-` stripped) with `var()` references renamed; stage-level presentation (`font-family`, `color`, `background`, font smoothing, `text-rendering`) dropped; `data-light-preset="alabaster"` aliasing dropped; multi-line shadow values folded to one line. **Token values are verbatim.** |
| `apps/desktop/src/renderer/src/theme/prism-surfaces.css` | none (new) | Written for Better-Vibe 2026-12-01. Maps the app's existing semantic tokens onto the `--bv-*` palette and rebuilds the donor's surface recipe (translucent tint + 1px alpha border + 1px inner specular highlight + backdrop blur, fixed 172° key light) as `.bv-glass` / `.bv-etched` / `.bv-sheen` / `.bv-rim`. |
| `apps/desktop/src/renderer/src/theme/palette-store.ts` | none (new) | Written for Better-Vibe 2026-12-01. Names, palette character lines and the swatch hex values in `PALETTES` are taken from the donor's quadrant blocks. |
| `apps/desktop/src/renderer/src/theme/prism-theme.ts` | none (new) | Written for Better-Vibe 2026-12-01: the live palette state and the DOM application of `data-palette` / `data-theme`. |
| `apps/desktop/src/renderer/src/theme/PaletteControl.tsx` | none (new) | Written for Better-Vibe 2026-12-01: the settings switcher, including the visible attribution line. |
| `apps/desktop/src/renderer/src/vial/vial-core.js` | `vial-core.js` | Ported 2026-12-01. UMD → ESM; the donor's three host reads (`document.documentElement` theme/perf, `window.devicePixelRatio`) became caller options; the literal `512000` became `DEFAULT_RULER_TOKENS` (ruler scale only); added `options.renderer: '2d'` and `options.showScaleLabels`. Simulation mathematics, WebGL2 shader, canvas2d fallback and geometry unchanged. The file carries its own copy of the donor NOTICE plus this modification notice: [`vial/NOTICE.md`](../../../apps/desktop/src/renderer/src/vial/NOTICE.md). |
| `apps/desktop/src/renderer/src/vial/vial-core.d.ts`, `vial-state.ts`, `Vial.tsx` | none (new) | Written for Better-Vibe 2026-12-01: the typed seam, the ACP-usage → fill/agitation mapping and the canvas/rAF host. No donor code. |
| `apps/desktop/src/renderer/src/model-picker/periodic-table.ts` | `vendor/periodic-picker/model-catalog.js` | Ported 2026-12-01. Only the table geometry is kept (18 × 7 compact layout, one symbol + Z per cell, the f-block collapsed onto La/Ac). The donor's per-element lore, benchmark matrices, badges and i18n tables are dropped as Antigravity-specific. |
| `apps/desktop/src/renderer/src/model-picker/families.ts` | `vendor/periodic-picker/model-catalog.js` | Re-derived 2026-12-01. The donor classified its own models by element-name grammar; Vibe's ids name no elements, so the five groups (flagship / generalist / specialist / fast / free) are re-derived from id + display name. Column choices follow the donor's group semantics. |
| `apps/desktop/src/renderer/src/model-picker/placement.ts` | `vendor/periodic-picker/periodic-2d-{picker,view}.js` | Re-derived 2026-12-01. Structural placement (column = family, row = rank within it, spill into free cells) replaces the donor's element-name matching and pagination. |
| `apps/desktop/src/renderer/src/model-picker/ModelSelector.tsx` | `vendor/periodic-picker/periodic-2d-{picker,view,style}.js` | Ported 2026-12-01. React component in place of the donor's DOM injection: the table/faint-cell/centre-well layout and the categorisation idea are kept; all host coupling (data-testid selectors, React-fiber walk, synthetic PointerEvents, `__ag*` globals, CDP bridge) is dropped and replaced with the app's own `models` prop + `onSelect` seam. |

## Integration edits that touch no upstream code

Made 2026-12-01 so the ported palette reaches the app's real surfaces:

- `apps/desktop/src/renderer/src/styles.css` — imports the two theme stylesheets.
- `apps/desktop/src/renderer/src/main.tsx` — arms the palette before the first render.
- `apps/desktop/src/renderer/src/App.tsx`, `shell/Shell.tsx` — add the
  `data-prism-surface="canvas" | "sidebar"` attributes the key-light rules target.
- `apps/desktop/src/renderer/src/settings/SettingsView.tsx` — mounts `PaletteControl`
  in the Appearance section.
- `apps/desktop/src/main/theme/theme-store.ts`, `theme/resolve-theme.ts` — first-launch
  appearance is now dark, and the pre-render window colour matches the default
  quadrant's canvas.
- `apps/desktop/src/shared/ipc/theme.ts`, `apps/desktop/src/main/index.ts`,
  `apps/desktop/src/preload/index.ts` — the palette family is reported to main
  (`theme:palette`) so the BrowserWindow's own background paints the active quadrant,
  not just the default one (T4, 2026-12-01: no donor code, an integration seam).
- `apps/desktop/e2e/prism-theme.spec.ts` (new), `apps/desktop/e2e/theme.spec.ts` —
  coverage for the six quadrants, live switching, persistence, the new default, and
  the window background following the family.

## Visible attribution

`Settings → Appearance` shows: *"Palettes adapted from Obsidian Prism by RMvdesi
(GPL-3.0-only; modified)."* The repository-level credit is in
[`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md).
