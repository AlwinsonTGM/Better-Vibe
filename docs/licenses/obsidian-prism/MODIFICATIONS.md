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
| `apps/desktop/src/renderer/src/motion/springs.ts` | `motion-engine.js` (`SPRING_PRESETS`, `springLinear`) | Ported 2026-12-01. UMD → typed ESM, no host globals. The six presets, the clamp ranges, the closed-form ODE solve (three branches by ζ) and the 40-sample `linear()` emission are **verbatim** — `motion/springs.test.ts` pins them against output captured by running the donor file itself. |
| `apps/desktop/src/renderer/src/motion/animate.ts` | `motion-engine.js` (`spring`, `stagger`, `hasLinearCss`, `resolveTier`) | Ported 2026-12-01. The tier→easing ruling (`off` → `steps(1, end)` + 0 ms, `subtle` → 120 ms `ease-out` with first/last keyframe only, `standard`/`ultra` → the solved `linear()` or `cubic-bezier(0.22, 1.25, 0.36, 1)`), the 16 ms/step and 96 ms stagger caps, and the dominant/spring curves are the donor's. Re-expressed as typed helpers over the Web Animations API, with a named slot so a second animation can interrupt the first. (V3) the `subtle` step ceiling became an option — the donor caps at 16 ms in `stagger` and at 20 ms in its `staggerMs` group runs, so `subtleStepMs` lets a group ask for the second number; the default is still the donor's 16 ms. |
| `apps/desktop/src/renderer/src/motion/reduced-motion.ts` | `src/runtime/reduced-motion-guard.js` | Ported 2026-12-01. Same precedence: tier `off` → `data-ignore-reduced-motion="1"` → `prefers-reduced-motion`, matchMedia cached per window. The donor's `data-ag-cs-*` host attributes became this app's `data-motion` / `data-ignore-reduced-motion`; the global `__agPrismReducedMotion` hook and the `ag-prism-rm-change` DOM event became a plain listener set (`subscribeReducedMotion`, `notifyGuardChange`). |
| `apps/desktop/src/renderer/src/motion/micro-interactions.ts` | `motion-engine.js` (`bindMicroInteractions`, `findPressBtn`, `isEditable`, `triggerIcon`'s press/hover steps, `HOST_SEL`) | Ported for V3 (M1). The delegation model is the donor's: three passive listeners on the document (`pointerover`, `focusin`, `pointerdown`), the host found by walking up from `event.target` so no component carries a handler, one binding per root kept in a `WeakMap`, a 150 ms per-host hover cooldown, the iconless-target memo, and the `relatedTarget` containment guard. The physics are verbatim — button press 520/30/0.72 at `scale(0.965)`, icon press 520/28/0.7 at `scale(0.9)` with `transformBox: 'view-box'` and origin `12px 12px`, the 420×96 ceiling, the "compose with an existing transform via the `scale` property" branch, and the donor's fallback hover step 420/22/0.85 at 1.12. Modified for Better-Vibe: typed ESM over narrow structural interfaces so the resolvers are unit-tested without a DOM; the donor's thought-content exclusion (`ag-prism-thought-*`, `data-prism-ignore`), its `data-testid`/class denylist and its icon registry are dropped (this app has neither), and the opt-out is `data-no-press-spring`; the icon marker is `[data-anim-icon]` / `[data-anim-icon-style]` with the host's own `<svg>` as the fallback. The tier gate is the donor's own (`standard`/`ultra` only); the reduced-motion veto is not re-implemented — `spring()` applies it. |
| `apps/desktop/src/renderer/src/motion/stagger-group.ts` | `motion-engine.js` (`stagger`'s defaults, and the `staggerMs` parameter set its icon/`drawStroke` group runs use) | Ported for V3 (M2). The group spring (360/28), the 45 ms row step clamped to 0–300 ms, the `subtle` step ceiling of 20 ms, and the `stagger()` call itself are the donor's numbers; `stagger-group.ts` adds this app's row seam (`[data-motion-row]`), one 4 px rise-and-fade entrance, and `fill: 'backwards'` so rows do not flash in before their delay. Nothing about the tier is duplicated — `stagger()` applies it. |
| `apps/desktop/src/renderer/src/motion/motion-tokens.css` | `motion-engine.js` (solver output), `workbench/styles/v2-tokens.css` (easing naming) | Derived 2026-12-01. `--ag-*` namespaced `--bv-*`; the six presets emitted as `--bv-spring-<preset>-{ease,duration}` straight from the solver. Token values are the donor's own output, not hand-tuned beziers. The donor's tier gate (`data-ag-cs-motion`) is rewritten as `:root[data-motion='off']`; the `prefers-reduced-motion: reduce` collapse is added; V7 added the `subtle` re-point block (2026-12-01) so CSS-only surfaces honour that tier too. |
| `apps/desktop/src/renderer/src/companions/pixel-art.ts` | `dual-mascot-rig.js` | **Art lifted** 2026-12-01 (V4). `CLAWD/CAT/DRAGON/WHALE_PARTS` became `SPECIES_PARTS`; the four `PALETTES`, the nine `SYMS` emotes, the three `whaleSpout` props, the `SPECIES_DEF` base phases and the grammar constants (`PX = 3`, `TICK_MS = 100`) are the donor's data. `drawPixelLayers` is the donor's `drawLayerSet` with its behaviour unchanged (transparent-cell skip, horizontal run merging); it is typed, the `colorResolver` hook is dropped and the glyph data is emitted as string arrays instead of the donor's packed `SPRITE_ATLAS_RAW`, so the art is readable and reviewable. Carries its own copy of the donor NOTICE plus the change notice: [`companions/NOTICE.md`](../../../apps/desktop/src/renderer/src/companions/NOTICE.md). |
| `apps/desktop/src/renderer/src/companions/rig.ts` | `dual-mascot-rig.js` (poses `idle`, `happy`, `wow`) | **Rewritten** 2026-12-01 against this app's agent states. Only three of the donor's ~90 `POSE_DSL` poses survive (`idle`, `happy` → busy, `wow` → attention), as pure functions of `(species, mood, tick)`. Not carried over: the model-camp roster (`CAMP_TO_KIND`), drag/ballistic physics, the mini-crab pile, `buildClipLayers`, the 100 ms `setInterval`, DOM measurement and the host's streaming hooks. |

No donor code, new in v2: `chrome/**` (the frameless bar and its drag / branch / status
/ tab helpers), `model-picker/{catalog-merge,catalog-store,dropdown-nav}.ts` +
`ModelDropdown.tsx` (the faceted dropdown — the model-source join is code we wrote in
v1), `companions/{CompanionStrip,CompanionControl,companions-store}`, `effort/**` (the
effort chip and its level logic; the donor's `vendor/effort-slider` was consulted for
its vocabulary only), `motion/{motion-tier,use-motion,MotionControl,index}.ts*`,
`vial/{vial-surface,vial-frame}.ts*` (B1's failure state, written against the vendored
core's real behaviour) and the pane work in `connection/`.

## Retired ports

- `model-picker/{periodic-table,families,placement,tile-nav}.ts` (+ their tests) and
  `model-picker/ModelSelector.tsx` — ported 2026-12-01 from
  `vendor/periodic-picker/model-catalog.js` and `periodic-2d-{picker,view,style}.js`
  for T3, **deleted 2026-12-01 (V2)**. The 2D table was a metaphor for Gemini's
  element-named families; Vibe's ids name no elements and come from several
  publishers, so the table was decoration over a six-item list. What remains of that
  port is `model-picker/catalog-merge.ts` — our own code, kept from v1: the
  session↔catalogue join, the context-window caption and its label ruling, the row
  order. **Nothing of the donor's periodic picker ships in v2.**

## Integration edits that touch no upstream code

Made 2026-12-01 so the ported palette reaches the app's real surfaces:

- `apps/desktop/src/renderer/src/styles.css` — imports the two theme stylesheets, and
  (V7) the pane-arrival keyframes the conversation columns animate on a tab switch.
- `apps/desktop/src/renderer/src/main.tsx` — arms the palette before the first render;
  (V7) imports the `motion/` barrel once, so the tier is painted onto `<html>` and the
  spring tokens plus the `off`/reduced-motion collapse are in the stylesheet before any
  surface (including Settings) is ever opened; (V3/M1) arms the delegated press/hover
  springs there, once for the whole app.
- `apps/desktop/src/renderer/src/App.tsx`, `shell/Shell.tsx` — add the
  `data-prism-surface="canvas" | "sidebar"` attributes the key-light rules target.
- `apps/desktop/src/renderer/src/settings/SettingsView.tsx` — mounts `PaletteControl`
  in the Appearance section, and (V4/V3) the `CompanionControl` and `MotionControl`
  sections of their own.
- `apps/desktop/src/renderer/src/conversation/Conversation.tsx` — (V4) one mount block
  + one memo for the companion strip above the composer.
- `apps/desktop/src/renderer/src/shell/Shell.tsx` — (V1/V6) mounts the chrome bar and
  hands it the shell's own verbs; the retired `#113` header's actions moved into it.
- `apps/desktop/src/main/chrome-window.ts`, `apps/desktop/src/shared/ipc/chrome.ts`,
  `apps/desktop/src/main/index.ts`, `apps/desktop/src/preload/index.ts` — (V1) the
  window verbs, the maximize-state push and the workspace branch read for the bar;
  `frame: false` on the BrowserWindow. No donor code.
- `apps/desktop/e2e/live.spec.ts` — (V6) the two-column split view and its re-captured
  baselines; `e2e/smoke.spec.ts` — the frameless shell's baselines.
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
(GPL-3.0-only; modified)."* Two more surfaces carry the same line for their own donor
material, so the credit travels with the art rather than only with the palette:

- `Settings → Pixel companion` — *"Pixel mascot art adapted from Obsidian Prism by
  RMvdesi (GPL-3.0-only; modified)."* ([`companions/NOTICE.md`](../../../apps/desktop/src/renderer/src/companions/NOTICE.md))
- `Settings → Motion` — *"Springs adapted from Obsidian Prism by RMvdesi
  (GPL-3.0-only; modified)."*

The repository-level credit is in [`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md).
