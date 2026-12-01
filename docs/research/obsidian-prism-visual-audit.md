# Obsidian Prism — Visual Donor Inventory

**Repo:** `/c/Users/PC/Documents/Vibe Better Design/_research/obsidian-prism`
**Commit:** `bf64fdc` — `release: v1.0.9-beta.2` (shallow clone)
**Licence:** GPL-3.0 (`LICENSE`, 35,153 B) — copyleft. Lifting code into a non-GPL frontend means GPL-3.0 for that frontend; re-deriving from the constants below is the safe path.
**Scope:** 472 tracked files. All eight artefact families located; every byte size you quoted verified exactly.

| # | Artefact | Primary path(s) | Bytes | Verdict |
|---|---|---|---|---|
| 1 | Design tokens | `workbench/styles/v2-tokens.css` | 25,275 | **REUSABLE** |
| 2 | `ui-runtime.js` (Ch1) | `ui-runtime.js` | 151,344 | **ANTIGRAVITY-COUPLED** |
| 3 | Vial maths | `vial-core.js` | 74,664 | **REUSABLE** |
| 3b | Vial host glue | `pulse-vial-bridge.js` | 30,983 | **ANTIGRAVITY-COUPLED** |
| 4a | Model catalog | `vendor/periodic-picker/model-catalog.js` | 70,612 | **REUSABLE** |
| 4b | 2D picker | `periodic-2d-picker/-view/-style.js` | 35,461 / 39,730 / 38,153 | **REUSABLE** |
| 4c | 3D picker | `periodic-picker.js`, `keyboard-3d-gl.js` | 312,729 / 571,967 | **ANTIGRAVITY-COUPLED** |
| 5 | Effort slider | `vendor/effort-slider/*` | 5,498 / 18,321 / 139,173 | **ANTIGRAVITY-COUPLED** |
| 6 | Mascots | `dual-mascot-rig.js` | 227,883 | art **REUSABLE** / rig coupled |
| 7 | Springs | `motion-engine.js` | 18,958 | **REUSABLE** |
| 8 | Injection | `cdp.js`, `inject.js`, `sidecars/daemon/main.mjs` | 13,584 / 62,505 / 3,791 | **ANTIGRAVITY-COUPLED** |

The architectural seam is clean: **pure maths/art modules (`vial-core`, `model-catalog`, `motion-engine`, `v2-tokens`) touch almost no DOM; every `bridge`/`coexist`/`host` file is where Antigravity enters.**

---

## 1. Theme palettes / tokens

`workbench/styles/v2-tokens.css` — 25,275 B, 693 lines. Siblings: `v2-components.css` 111,840; `studio-preview.css` 67,388; `workbench-shell.css` 21,186.

**Correction: six quadrants, three palettes — not four.** There are 3 palettes × 2 themes. Your four names are Q1, Q2, Q5, Q6; **Titanium Prism (Q3/Q4) was unlisted.**

| Block | Selector (line) | Tokens |
|---|---|---|
| base | `.ag-v2-stage` (7) | 56 |
| serif-off | `.ag-v2-stage[data-serif="off"]` (90) | 3 |
| **Q1 Obsidian Dark** | `[data-palette="obsidian"][data-theme="dark"]` (97) | 71 |
| **Q2 Daylight Crystal** | `[data-palette="obsidian"][data-theme="light"]` (201) | 71 |
| Q3 Titanium · Deep Indigo Dark | `[data-palette="titanium"][data-theme="dark"]` (298) | 71 |
| Q4 Titanium · Nebula Light | `[data-palette="titanium"][data-theme="light"]` (394) | 52 |
| **Q5 Warm Charcoal** | `[data-palette="warm"][data-theme="dark"]` (469) | 71 |
| **Q6 Warm Alabaster** | `[data-palette="warm"][data-theme="light"], [data-theme="light"][data-light-preset="alabaster"]` (563) | 71 |
| optical · dark / light | `.ag-v2-stage[data-theme="dark"]` (658) / `="light"` (678) | 13 / 13 |

**492 declarations, 139 unique property names**, and a perfectly uniform **71 tokens per full palette block** — so a new palette is copy-one-block-and-recolour. That regularity is the file's most liftable property.

**Structure:** pure CSS custom properties on a descendant-scoped selector, **not `:root`**. Switching is by two data-attributes (`data-palette`, `data-theme`) plus an orthogonal `data-light-preset="alabaster"` that aliases warm-light without needing `data-palette="warm"`. Set from `workbench/app.js:1862,1905,2008-2009`.

Naming is layered: **semantic primitives** (`--background`, `--surface-1..3`, `--card`, `--foreground`, `--primary` — host-shaped but inert); **`--ag-cs-*`**, the real design system; and **`--ag-v2-*`** geometry/type — `--ag-v2-radius: 6px`, `--ag-v2-specular: 0.095`, `--ag-v2-border-alpha: 0.115`, `--ag-v2-glass-blur: 20px`, `--ag-v2-grain-alpha: 0.022`, plus a **derived radius ramp** (`-xs: max(2px, calc(radius − 2px))`, `-md: calc(radius + 2px)`, `-lg: calc(radius + 4px)`) so the whole scale retunes from one value. Type scale `--ag-fs-micro: 10px` → `--ag-fs-prose: 15px` → `--ag-fs-title: 22px`, over three stacks (`Newsreader`, `Google Sans Mono`, `JetBrains Mono`).

**M3 tonal elevation — confirmed, 5-step.** Each block carries a commented ramp `--ag-cs-tonal-0…4` (0 = sunken, 4 = raised):
- **Obsidian Dark** (178): `#09090b · #0e0e11 · #151519 · #1c1c22 · #24242c`
- **Daylight Crystal** (275): `#e8eef6 · #f4f7fb · #ffffff · #edf2f9 · #ffffff`
- **Warm Alabaster** (635): `#ebe6dc · #f6f4ee · #ffffff · #f1eee5 · #ffffff`

Light ramps are **non-monotonic** (`tonal-3` darker than `tonal-2`) — M3 light-mode elevation is carried by shadow + border, not lightness. Plate that before reuse. Companion optics: `--ag-cs-tonal-wash` (0.045α), `--ag-cs-specular` (0.095→0.96), `--ag-cs-border-1/2`, `--ag-cs-sheen: linear-gradient(172deg, …)`. The **fixed 172° key-light angle** recurs in both optical blocks (`--ag-sheen`, commented "光线有来向（左上 12°）") — one consistent light direction across every surface is the core of the look.

Also: 6-step heat ramp `--ag-v2-heat-0..5` (`rgba(255,255,255,0.04)` → `rgba(176,162,240,0.94)`); Google 4 (`#4285f4 #ea4335 #fbbc04 #34a853`); prism accents (`cobalt #4c8df6`, `iris #9b72cb`, `coral #d96570`, `amber #f2b84b`); pool (`claude #5b89d6`, `pro #846dc9`, `flash #629ebd`); mascot (`#e06c65`/`#23171b`); and an 8-slot code-syntax set declared per theme at stated ≥4.5:1.

**Verdict: REUSABLE.** Zero host selectors, zero JS, zero globals. Only `.ag-v2-stage` needs re-scoping.

---

## 2. `ui-runtime.js` — the Ch1 core runtime

`ui-runtime.js` — 151,344 B. UMD → `globalThis.__agCsUiMain`, `VERSION = '1.0.9-beta.2'`.

**It is neither the visual layer nor a loader — it is the stateful core controller**, and the *last* of 16 parts concatenated into Channel 1 (`src/compiler/part-preprocess.cjs:38-55`):

```
dom-bus, reduced-motion-guard, font-customizer, titlebar-overlay, ripple-worker,
i18n-core, animated-icons, motion-engine, ripple-core, conv-aura, smooth-caret,
home-ripple-host, model-glyph-crystal, stream-choreography, prism-rim-canvas,
ui-runtime ← last
```

Internal sections: *Thought Translator Isolation* (334), *React Fiber & Store Bridge* (371), *Domain Controllers* (542), *Root Attrs & Sync* (643), *Composer Box* (816), *Host Animated Icons* (1144).

It: (a) resolves the host's React **store and service objects by walking the fiber tree**; (b) derives conversation identity; (c) computes dirty-flag sets from a MutationObserver and writes root attributes; (d) aggregates ~14 sibling globals via `gMod()/wMod()`; (e) merges i18n string slices with a "lite shim" fallback; (f) enforces a single-instance guard (`version === VERSION && codeHash` → `refreshConfig` and return).

Telling: **only 6 `querySelector` calls in 151 KB**, all generic (`table.md-table-el`, `.md-table-host`). Not a styling module.

### Microkernel — confirmed

`src/channels/registry.cjs` (34,340 B) is the SSOT: `CHANNEL_STATIC_SPECS`, a frozen array of `defineSpec({...})` with `channelNumber`, `tier`, `files[]`, `mountGlobal`, `budgetBytes`, `probeLines`, and a CDP `cdpBuildFn`/`cdpRemoveConst` pair. Support: `builders-core/-runtime/-studio/-addons/-i18n.cjs`, `channel-teardowns.cjs`, `teardown.cjs`, `host-guard.cjs`.

**17 on-demand channels, Ch2–Ch17** (off ⇒ 0 compile / 0 inject / 0 resident):
`2 omni · 3 sidebar · 4 hostI18n · 4.5 swarmI18n (OOPIF) · 5 thought · 6 inlineDiff · 7 wallpaper · 8 periodicPicker · 9 settings · 10 mascot · 11 suggester · 12 homeStudio · 13 telemetry · 14 effortSlider · 15 workbenchEnhancer · 16 contextMenu · 17 projectPartitions`

### "< 390 KB Ch1" — verified

From `.github/ARCHITECTURE.md:54` and `docs/adr/ADR-004`:
- Hard ceiling **`< 390,000 B`**; W6 ratchet `<= 389,200 B`.
- Measured `auto = 378,896 B`; 9 locale packs `378,043–378,374 B`; `tr = 378,230 B`.
- Nested: `pulse-vial-bridge.js < 31,000 B` (30,970 measured), `configRefresh < 4,096 B` (3,866).
- Enforced by `test/gates/bundle-budget.test.mjs`; `CONTRIBUTING.md` forbids minifying/obfuscating to hit it — headroom came from splitting `crystal-prism-core.js` out to Ch14.

**Verdict: ANTIGRAVITY-COUPLED** — via the **React Fiber bridge**, not `window.agy*` (zero such globals in Ch1):
- `Object.keys(el).find(s => s.startsWith('__reactFiber$'))`, then walks `f.return` / `f.memoizedProps` / `f.dependencies.firstContext`.
- Duck-typing: `p.store.getState`, `v.getCascadeTrajectory`, `store.getState().userStatus.name`, `store.getState().conversation.convoState` (`.type ∈ {active,subagent}` → `.cascadeId` / `.childConversationId`).
- Test-ids built by `_ts = s => '[data-testid="' + s + '"]'` (72-74): `conversation-view`, `agent-input-box`, `conversation-row-sidebar`, `model-selector-panel`, `model-selector-trigger`, `autoscroll-viewport`, `thinking-collapsible-trigger`, `worked-for-collapsible`, `aux-pane-split`, `step-plan`, `changed-files-card-header`, `background-task-command`, `home-greeting`, `subagent-tab-conversation`.
- Classes: `.agy-home`, `.surface-composer-card`; **31 distinct `.agy-*`** in `style.css` (`.agy-user-bubble`, `.agy-textarea`, `.agy-shell`, `.agy-toast`, …).
- `location.pathname.match(/\/c\/([0-9a-f-]{36})/i)`, `data-cascade-id`.
- Consumes `__agCs*`, `__agPrism*`, `__agMotionEngine`.

Portable: the dirty-flag diffing strategy, the `codeHash` idempotency guard, and the budget discipline.

---

## 3. The shallow-water context vial

`vial-core.js` 74,664 B; `pulse-vial-bridge.js` 30,983 B.

### Renderer: WebGL2 + canvas2d fallback, no WebGL1

`vial-core.js:948,959` → `getContext('webgl2', glOpts())`; shader begins **`#version 300 es`**, `precision highp float` (frag) / `mediump`. **No WebGL1 path.** `:932` → `getContext('2d')` fallback; `getRendererMode()` (:979) returns `'webgl2'` when GL is alive and not context-lost, else `'2d'`. A third 2d context (:969) is a scale canvas. A full parallel 2D implementation (~1133-1310) mirrors the shader's column, meniscus, refraction filaments and bubbles — the look survives without GL.

### The maths — 24-node 1D damped shallow-water height field

Header (`:9-11`):
```js
WAVE_NODES=24, TUBE_X=34, TUBE_OUT_R=21.6, TUBE_IN_R=19.6, LIP_Y=18.5
FIXED_DT=1/120, MAX_FRAME_DT=0.05, MAX_SUBSTEPS=8, GRAVITY=460.0, SETTLE_MIN_AGE_SEC=1.1
```

Integrator (`:121-155`, "2. 24 节点 1D 阻尼浅水波"):
```js
const c2 = 380.0;        // wave speed²  (c ≈ 19.49 u/s)
const damp = 2.65;       // velocity damping
const restore = 26.0;    // pull to rest height
const tiltPump = -tiltAcc * 0.30;
lap = h[i-1] + h[i+1] - 2*h[i];                            // 3-point Laplacian
acc = c2*lap - damp*v[i] - restore*h[i] + tiltPump*norm;   // norm ∈ [-1,1]
v[i] += acc*dt;  h[i] = clamp(h[i] + v[i]*dt, -10, 10);
meanFix = (sum(h)/24) * 0.025;                             // volume conservation
```
Derived: **ω₀ = √26 ≈ 5.099 rad/s, ζ = 2.65/(2√380) ≈ 0.068** — heavily underdamped (ω_d ≈ 5.087), which is why it visibly sloshes for seconds. Stability: with `c2=380, dt=1/120`, the explicit Laplacian sits at `c2·dt² ≈ 0.0264` against a 4-point CFL limit of 0.25 — ~9.5× margin.

Coupled **gravity pendulum** for tube tilt (`:98-116`):
```js
omegaT = 7.2; zetaT = 0.40;
accT = -2*zetaT*omegaT*tiltVel - omegaT*omegaT*tiltAngle + streamTorque;
// streamTorque = sin(t*1.55)*0.22 + sin(t*2.7 + 1.1)*0.09
tiltAngle = clamp(tiltAngle + tiltVel*dt, -0.48, 0.48);   // ±27.5°
```
Fill clamped `0.06…0.95`, default `0.46`. Settle gates: wave zeroing at `restEnergy < 0.05`; tilt zeroing at `|tilt| < 0.00035 && |tiltVel| < 0.0012`.

The field is **1-D and trivially separable** — two `Float32Array(24)`, no DOM, no GL types. `sampleWaveAt(nx)` lerps across nodes; `localSurfaceY()` adds `tan(tiltAngle)*x`; `boreHalfWidthAt` is pure trig.

### "512K" = the token budget

`maxTokens: … > 0 ? … : 512000` (`:810`, `:840`, `:1063`). **512K = 512,000 tokens**: the vial is a *context-window gauge*, fill = consumed fraction of a 512K context; the right-hand laser-etched ruled scale (`:1060`) is a token ruler.

Inconsistency worth flagging: `model-catalog.js:41` uses `DEFAULT_MAX_CONTEXT_TOKENS = 524288` (`512*1024`), commented "Antigravity 512K standard context capacity". Two different "512K" constants (512000 vs 524288, 0.86 % apart) coexist — pick one.

### Separability

**`vial-core.js` is essentially DOM-free:** 3 total host refs — `document.documentElement` (`:824`, `:855`, theme), `window.devicePixelRatio` (`:1350`, DPR clamp). Zero `data-testid`. API is `mountPhysicalWaterVial(canvas, options)` taking a caller-owned `<canvas>` + optional `getState()`; default 96 × 220 CSS px.

Uniforms are all plain numbers — `u_fill`, `u_tilt`, `u_tiltTrig` (precomputed sin/cos), `u_wetL`, `u_wetR`, `u_pendant`, `u_dark`, `u_critical`, `u_camp`, `u_hoverSlice`, `u_ratios` (vec3), `u_tint` (vec3), `u_drops`/`u_bubbles` (vec4), `u_bubShape` (vec2). Nothing host-derived. **REUSABLE.**

`pulse-vial-bridge.js` is the inverse: one minified 30,983 B line with a string-pool dictionary. It is the *sensor*, and all coupling lives here — test-ids `context-percent`, `context-tokens`, `context-model`, `context-summary`, `five-balance`, `week-balance`, `tps`; `[data-cascade-id]`; globals `window.agPulseHost`, `__agPulseExternalBridge`, `__agPrismMetricsCall`/`__agPrismMetricsResolve` (hand-rolled promise-ID RPC over a global), `__agCsPulseBridgeInst`, `__agPrismMetrics{getMetrics}`; host element `ag-pulse-status-bar`. Polls on `visibilitychange`/`blur`/`focus` with 2500 ms (streaming) / 4800 ms (idle) TTLs and a 16-entry LRU. **ANTIGRAVITY-COUPLED** — port the idea (poll host metrics → normalised fill), not the code.

---

## 4. The periodic-table model picker

`vendor/periodic-picker/` holds sixteen files — your six plus eight more (`pbr-grain-assets.js` 280,499; `bento-ui.js` 194,387; `oled-cyber-screen.js` 123,152; `host-bridge.js` 72,878; `audio-fx.js` 27,849; `periodic-i18n-9loc.js` 22,545; `periodic-2d-sync.js` 16,439; `orch-live-badge.js` 10,075; `periodic-picker-stub.js` 2,045).

### 2D pure-DOM vs 3D WebGL — clean split

| File | Bytes | WebGL2 | fiber | test-ids | Verdict |
|---|---|---|---|---|---|
| `periodic-2d-picker.js` | 35,461 | 0 | 0 | 0 | REUSABLE |
| `periodic-2d-view.js` | 39,730 | 0 | 0 | 7 (param) | REUSABLE |
| `periodic-2d-style.js` | 38,153 | 0 | 0 | 0 | REUSABLE |
| `model-catalog.js` | 70,612 | 0 | 0 | 0 | REUSABLE |
| `host-bridge.js` | 72,878 | 0 | 1 | 21 | COUPLED |
| `periodic-picker.js` | 312,729 | 1 | 0 | 18 | COUPLED |
| `keyboard-3d-gl.js` | 571,967 | **4** | 0 | 0 | **3D WebGL2** |

`periodic-2d-picker.js:2` states its own contract: *"pure DOM: 0 WebGL2, 0 Canvas, 0 continuous rAF"* (v1.0.8: "2D flat picker, −80 %+ payload, 0 resident WebGL2"). It exports `mountPeriodicPicker({ root, doc, mode })` — **caller supplies the root**, so it lifts cleanly. `periodic-2d-style.js` self-injects a `<style>` (1 `createElement('style')`, 8 `STYLE_ID` refs). `keyboard-3d-gl.js` is the only true WebGL2 renderer (the 3D "mechanical keyboard" mode). The repo reports 2D ≈ 160 KB vs 3D ≈ 831 KB — its own stated reason for making 2D default.

Coupling, where present, is `host-bridge.js`, whose header reads *"React Fiber / DOM Menu Bridge, Native Tooltip Suppressor, Honest 512K Telemetry & Shared Effort Memory"*: 39 `querySelector` calls on host test-ids (`model-selector-panel [role="menuitem"]`, `model-selector-panel [role="option"]`, `model-selector-trigger`, `context-tokens`, `context-percent`, `tps`, `input-cancel-button`, plus `[data-testid*="composer"/"input"/"token"]`), and globals `__agPrismTelemetry` (×10), `__agPeriodicModelCatalog`, `__agPeriodicHostBridge`, `__agCsPulseBridgeInst`, `__agPrismUsage`, `__agPrismMetrics`, `__agPeriodicMockHost`.

### `model-catalog.js` — the metadata schema

Docblock: *"Standalone zero-DOM-dependency catalog engine"* → `globalThis.__agPeriodicModelCatalog`. Zero `querySelector`. Contents:

- **`ELEMENTS_90`** — 90-slot main table + **28 f-block IUPAC elements** (`SLOT_BY_Z`, `ELEMENT_BY_NAME`). The metaphor is literal: each model is an element with atomic slot Z.
- **Parser/aggregator** — `parseElementModelLabel`, `matchGoogleElementModels`; label grammar `/^(.*?)\s*\((off|minimal|low|medium|high|xhigh|extra|max)(?:\s+thinking)?\)\s*$/i`.
- **Aux classifier/paginator** — `classifyNonElementOption`, `matchHostAuxModels`, `AUX_PAGE_SIZE = 6`, `getAuxPageCount`, `getAuxPageSlice`, `findAuxPageForId`.
- **Benchmark DB** — `BENCHMARK_2026Q4_DB`, `resolveBenchmarkMetrics`, with an explicit honesty rule: *never borrows Carbon or GPT-OSS scores for unknown/unbenchmarked models* (`isKnownBenchmark`).
- **Effort vocabulary** — `EFFORT_ORDER = ['off','minimal','low','medium','high','xhigh','max']`; `EFFORT_NORM_MAP = {off:0.12, minimal:0.2, low:0.25, medium:0.5, high:0.78, xhigh:1.0, max:1.0}` (note `xhigh` and `max` both → 1.0).

Per-model record: `sciName`, `sweName`, `tps`, `defaultTier`, and a `tiers` map keyed `low|medium|high|xhigh`, each with four scores `{aa, term, sci, swe}`:
```js
tiers:{ low:{aa:47,term:32.8,sci:54.2,swe:64.0}, medium:{aa:55,term:51.4,sci:62.8,swe:72.5},
        high:{aa:60,term:61.9,sci:68.4,swe:77.8}, xhigh:{aa:61,term:63.6,sci:71.3,swe:79.3} }
```
Presentation keys: `accentHex`/`accentHexLight`, `secondaryHex`/`secondaryHexLight`, `glowRgba`, `taglineEn/Zh`, `scenesEn/Zh`, `roleTag`, `shortLabel`, `subLabel`, `badgeCode`, `groupKey`, `miniKey`, `oledAuxId`, `baseName`, `nativeDescription`, `priority`. So the schema is a **4-effort × 4-benchmark matrix + per-element colour/typography metadata** — a reusable data model for any "pick a model on quality/cost tradeoffs" UI.

**Verdict:** `model-catalog.js` + the three `periodic-2d-*` files are **REUSABLE** (self-contained UMD, caller-supplied root, zero host globals); `periodic-picker.js` / `keyboard-3d-gl.js` are **COUPLED** (18 test-ids, 18 `__ag*` globals).

---

## 5. The effort slider

`vendor/effort-slider/` — `effort-i18n.js` 5,498; `slider-coexist.js` 18,321; `upstream-client.js` 139,173.

**Controls:** the host's **reasoning-effort level** for a model — the seven-value `['off','minimal','low','medium','high','xhigh','max']` — as a custom draggable "energy" knob injected *into* Antigravity's own model-selector popover.

`upstream-client.js` is minified but still carries upstream identity: it registers `root.AntigravityCodexEffortSlider`; style id `ag-codex-effort-slider-styles`. Constants `KNOB_RADIUS = 14`, `ENERGY_START = 0`, `ENERGY_END = 0.5`. Attribute contract: `data-ces-hide-panel`, `data-ces-effort-group-item`, `data-ces-has-icon`, `data-ces-orch-row`, `data-ces-model-selected`, `data-ces-orch-tunable`, `data-ag-cs-orch-l2`, `data-ag-cs-orch-l3`, `data-ag-cs-model-submenu`.

**How it talks to the host — no IPC, pure DOM synthesis** against the model-selector:
```js
_S_MP   = '[data-testid="model-selector-panel"]'
_S_EG   = '[data-testid="model-selector-effort-group"]'
_S_EOPT = '[data-testid="model-selector-effort-option"]'
_S_MI   = '[data-testid="model-selector-item"]'
_S_MO   = '[data-testid="model-selector-orchestrator"]'
```
It **finds the real host effort radio/menu items and drives them**: 5 `dispatchEvent`, 3 `MouseEvent`, 3 `PointerEvent` constructions, one `__reactFiber$` read. `slider-coexist.js` also polls `model-selector-trigger span[style]`, `agent-response`, `autoscroll-viewport`, `conversation-row-sidebar`, and reads the model label back via `AG_MODEL_LABEL_RE` to keep its indicator synced (`syncHost`, `syncRim`, `readDims`, `closeDelayMs`, `curMotionTier`), persisting "shared effort memory" in `localStorage`.

`effort-i18n.js` is the only fully portable file: an 18-key 9-locale frozen dictionary (`motionLbl`, `fastLbl`, `quickLbl`, `fullLbl`, `ticksLbl`, `hiLbl`, `dimLbl`, `hidLbl`, `copyBtn`, `copiedBtn`, `resetBtn`, `closeBtn` + hints).

**Verdict: ANTIGRAVITY-COUPLED** (i18n excepted — REUSABLE). The slider is a parasite on a specific host menu tree; synthetic `PointerEvent`/`MouseEvent` dispatch and `__reactFiber$` reads are meaningless elsewhere.

---

## 6. The pixel companion sprites

`dual-mascot-rig.js` 227,883; `vendor/clawd-mascot/tavern-atlas-data.js` 236,452; `vendor/clawd-mascot/octopath-stage-webgl.js` 83,926.

### Not baked atlases — procedural pixel rigs

**Correction to the brief:** the mascots are **not** base64 sprite sheets. `dual-mascot-rig.js` is a **procedural pixel-grid renderer** — a per-species part dictionary composited to a 2D canvas each tick.

Its header states the grammar: *"双宠像素骨架与物理引擎 (Aligned to Official Claude Clawd Pixel Grammar) — 主宠栅格 PX = 3（每格 3 CSS px），离散动画节拍 TICK = 100ms；主体与腿爪耳尾零黑描边、零眼高光噪点、纯方块几何、暗部色 's'、1x2 竖瞳 'o'"* → **PX = 3 CSS px per cell, TICK = 100 ms, zero black outline, zero eye-specular noise, pure square geometry, shade char `'s'`, 1×2 vertical pupil `'o'`.** `CANVAS_W = 96`.

**Frame format is a pose recipe, not a rect index:**
- Part dicts: `CLAWD_PARTS`, `CAT_PARTS`, `DRAGON_PARTS`, `WHALE_PARTS`.
- `POSE_DSL` + `POSE_RECIPES` → `ALL_POSE_KEYS = union(...) + 'yawnStretch'`.
- `buildClipLayers(kind, poseKey, tickIdx, opts)` composites layers; parity `tickIdx % 2`, `phase4 = tickIdx % 4`; `YAWN_STRETCH_SPLIT`, `CLIP_MS` split the yawn/stretch clip.
- `BLINKABLE_POSES`, `BLINK_SINGLE`, `BLINK_DOUBLE`; `CRYSTAL_HIDE_POSES`, `CRYSTAL_OK_SYMS`; a chroma-recolour cache (`CHROMA_CACHE`, `CHROMA_HEX`, `CHROMA_STOPS`, `CHROMA_STORE_KEY`).

### Four species
```js
SPECIES_ORDER = ['c','k','d','w']
SPECIES_DEF = [
  {key:'k', kind:'cat',    label:'Gemini Cat',     basePhase:14},
  {key:'c', kind:'clawd',  label:'Claude Clawd',   basePhase:0 },
  {key:'d', kind:'dragon', label:'GPT Dragon',     basePhase:23},
  {key:'w', kind:'whale',  label:'DeepSeek Whale', basePhase:31},
]
```
Roster: `{c:1, k:1, d:quad?1:0, w:quad?1:0, minis:…}` — Clawd + Cat default, Dragon + Whale in "quad" mode, plus a mini-crab pile (`CRAB_ENCOUNTER_SEQ`, 79 `crab` refs). `encodeMascotSpec`/`parseMascotSpec`; phase offsets stagger motion so pets don't move in lockstep.

**No sprite-sheet generator ships** — the art *is* code, so there's nothing to bake, but equally nothing to extract as an asset. Want bitmaps, you'd run the rig and rasterise.

`tavern-atlas-data.js` is the one **genuinely baked atlas**: frozen `__agOctopathTavernAtlas` with `wallW: 512, wallH: 288`, three `data:image/webp;base64` payloads, and **16 prop rects** carrying `{x,y,w,h,anchorY,emissive,glowX,glowY}` — `chandelier, lantern, hearth, booksTable, astrolabe, barrelStack, stoolMug, potionRack, candelabra, luggageScrolls, mossRock, miniLanternPost, fgPillarLeft, fgPillarRight, garland, rug`. That's the HD-2D tavern *environment* (Ch9) consumed by `octopath-stage-webgl.js` (depth-layered parallax, rasterised atmosphere) — a background, not a character sheet.

**Verdict:** `dual-mascot-rig.js` — art/maths **REUSABLE** (pixel grammar + part dictionaries lift cleanly as pure geometry + canvas2d); the *rig drivers* are coupled (`CAMP_TO_KIND` maps model camp → pet; reads host streaming state). `tavern-atlas-data.js` — **REUSABLE** (pure data + webp). `octopath-stage-webgl.js` — reusable renderer, scene-specific to that art.

---

## 7. Damped-spring motion

`motion-engine.js` — 18,958 B. UMD → `__agMotionEngine`.

The best-structured maths in the repo: a **closed-form analytic damped-harmonic-oscillator solver** emitting CSS `linear()` easing strings. No per-frame JS integration — it solves the ODE in closed form, samples 40 keyframes, and hands the browser a pre-baked curve so the compositor animates.

### Presets (`:5-10`)
```js
SPRING_PRESETS = Object.freeze({
  snappy:   {stiffness:420, damping:30, mass:0.9 },
  bouncy:   {stiffness:380, damping:20, mass:1   },
  default:  {stiffness:380, damping:26, mass:1   },
  gentle:   {stiffness:260, damping:26, mass:1.05},
  micro:    {stiffness:440, damping:24, mass:0.85},
  indicator:{stiffness:430, damping:32, mass:0.9 },
});
```
Derived (`ω₀ = √(k/m)`, `ζ = c/(2√(km))`) — computed here, not in the repo:

| preset | k | c | m | ω₀ rad/s | ζ | regime | ω_d |
|---|---|---|---|---|---|---|---|
| snappy | 420 | 30 | 0.90 | 21.602 | **0.772** | under | 13.744 |
| bouncy | 380 | 20 | 1.00 | 19.494 | **0.513** | under | 16.733 |
| default | 380 | 26 | 1.00 | 19.494 | **0.667** | under | 14.526 |
| gentle | 260 | 26 | 1.05 | 15.736 | **0.787** | under | 9.712 |
| micro | 440 | 24 | 0.85 | 22.752 | **0.621** | under | 17.842 |
| indicator | 430 | 32 | 0.90 | 21.858 | **0.813** | under | 12.717 |

**All six are underdamped (0 < ζ < 1)** — deliberate. The 0.51–0.81 band is well chosen: `bouncy` (ζ=0.513) overshoots ≈16 % and is the only clearly springy one; `indicator` (0.813) overshoots ≈1.4 % and reads smooth. Nothing is critical or over-damped, so **overshoot is used as a hierarchy signal** (looser = more playful element), not as noise.

### Solver (`springLinear`, `:63-104`)

Clamps: `k ∈ [20,3000]`, `c ∈ [1,400]`, `m ∈ [0.05,20]`, `velocity ∈ [-50,50]`, `restDelta`/`restSpeed ∈ [0.0001,0.05]` (def 0.001), `sampleCount ∈ [12,96]` (def 40). Three closed-form branches:

- **Under** (`z < 1−1e-5`): `wd = w0√(1−z²)`, `b = (v0 − z·w0)/wd`, `pos(t) = 1 + e^(−z·w0·t)·(−cos(wd·t) + b·sin(wd·t))`
- **Over** (`z > 1+1e-5`): `g = w0√(z²−1)`, `r1,2 = −z·w0 ± g`, `c1 = (v0+r2)/(2g)`, `c2 = −1−c1`
- **Critical**: `b = v0 − w0`, `pos(t) = 1 + e^(−w0·t)·(−1 + b·t)`

Duration via scan `dt = 1/240` up to `3.6 s` until `|1−pos| < restDelta && |vel| < restSpeed`; clamped `[0.08, 3.6] s`. Output: 40 samples, `[0]=0`, `[n−1]=1`, intermediates `toFixed(4)`, joined as `linear(...)`. Memoised in a 64-entry LRU keyed `k|c|m|v0|rD|rS|n`. Fallback `BEZ = 'cubic-bezier(0.22, 1.25, 0.36, 1)'`, gated on `hasLinearCss()`.

**Tiers:** `TIERS = ['off','subtle','standard','ultra']`. `off` → commit final styles, `noop(0,'step-end')`. `subtle` → **no solve at all**: fixed `120 ms`, `ease-out`, keyframes collapsed to first+last. That's a good pattern — the accessibility path is a *cheaper algorithm*, not just a shorter duration.

**Per-component overrides** show the tuning range: stagger queue 360/28; stroke draw 290/26; stagger items 260/26; sparkle 420/22/0.85; icon press 520/28/0.7 (`transformOrigin: '12px 12px'`); button press 520/30/0.72. Presses run stiffer (520) than layout (380) — short travel, fast response.

### `--ag-spring-*` custom properties

Only **one** pair exists in `workbench/styles/`, at `v2-tokens.css:20-21`:
```css
--ag-spring-sidebar-ease: cubic-bezier(0.22, 1.08, 0.36, 1);
--ag-spring-sidebar-dur:  300ms;
```
CSS-side springing is essentially absent — the system is JS-only. Note `0.22,1.08,0.36,1` is a mild-overshoot Bezier (y₁ = 1.08 > 1), a hand-tuned stand-in for the solver.

### Easing inventory

Tokens (`v2-tokens.css:73-80`): `--ag-ease-out: cubic-bezier(0.16,1,0.3,1)` (enter/expand) · `--ag-ease-standard: cubic-bezier(0.2,0,0,1)` (hover/state) · `--ag-ease-in: cubic-bezier(0.4,0,1,1)` (exit) · `--ag-ease-spring: cubic-bezier(0.34,1.4,0.64,1)` (micro-rebound only) · `--ag-dur-1..4: 120/180/240/320 ms`.

Raw frequency across `workbench/styles/` (deduped):
```
12× (0.16, 1, 0.3, 1)       ← dominant "out"
 7× (0.22, 1, 0.36, 1)
 4× (0.22, 1.08, 0.36, 1)   ← sidebar spring
 4× (0.2, 0, 0, 1)
 3× (0.34, 1.4, 0.64, 1)
 2× (0.34, 1.24, 0.64, 1)
 1× (0.4, 0, 1, 1)   1× (0.2, 0.9, 0.3, 1)   1× (0.18, 1, 0.32, 1)
```
House style: **fast-out, long-settle**, y₁ ≈ 1, with a small overshoot cluster at 1.24–1.4 reserved for micro-interactions.

**Verdict: REUSABLE.** It touches elements (`el.animate`, `getAttribute`, `isThoughtExcluded` matching `/ag-prism-thought-(raw-toggle|overlay)/`, `HOST_SEL = 'button, a, [role="button"], summary, [data-icon-host]'`), but **`springLinear()` is a pure function of numbers** and extracts verbatim. Highest value per byte in the repo: 19 KB for a whole spring system.

---

## 8. How injection works

**`cdp.js` — 13,584 B.** A **facade**, explicitly: *"CDP 核心兼容门面（Facade）：聚合 src/ 下无环分层模块，100% 保持历史导出与 CLI 契约"*. No transport logic — re-exports `src/cdp/transport.cjs`, `src/cdp/partitions-binding.cjs`, `src/config/{schema,store}.cjs`, `src/platform/{process-probe,shortcut-flags,win-lnk,linux-desktop}.cjs`, `src/utils/fs-safe.cjs`; constants `PID_FILE = .daemon.pid`, `PORT_FILE`. `process-probe.cjs` locates Antigravity's Electron process; the transport speaks raw CDP.

**`inject.js` — 62,505 B.** The orchestrator: *"Inject Obsidian Prism into Antigravity windows over CDP (`--watch` for daemon hot-reload)."* Two-tier:
1. **`Page.addScriptToEvaluateOnNewDocument`** — persistent per-page script, so injection survives reloads and new documents (`syncEntryNewDocScript`, `syncRuntimeChannelScriptsOnEntry`, `clearAllEntryScripts`).
2. **`Runtime.evaluate`** — immediate eval for hot paths (5 sites here, 2 each in `transport.cjs` and `partitions-binding.cjs`).

Channel-aware via `applyRuntimeChannelsOnce` / `buildRuntimeChannelBundleMap`, both derived from `cdp.CHANNEL_REGISTRY` — same SSOT as §2. Config pushed by `updateConfigBatch` (>4 KiB payloads take a `JSON.parse` fast path so the renderer main thread never compiles giant object literals) and `updateConfigSetting`; incremental refresh broadcast by `createFastConfigRefreshBroadcaster` (the `< 4,096 B` budget). Liveness/locking: `isAlive(pid)`, `acquireLock()`, `watch()`. Secrets scrubbed by `sanitizeSecretText`.

**`sidecars/daemon/main.mjs` — 3,791 B.** A thin compatibility shell (*"守护进程兼容入口壳（薄 Facade：保持 plugin.json 启动路径、CLI 行为与全部 named exports 100% 兼容）"*) re-exporting `src/daemon/*.mjs`. Despite 3.8 KB the subsystem is large: `session-fsm.mjs`, `channel-sync-engine.mjs`, `compile-cache-guard.mjs`, plus sidecars `addon-registry.mjs` 44,160, `conversation-archive.mjs` 138,971, `update-service.mjs` 27,675, `storage-guard-ui.mjs` 13,677, `gomemlimit-service.mjs` 12,165.

Per `sidecar.json` (`restart_policy: "always"`, `has_web_ui: false`) its job is *"Zero-ASAR live optical UI injection, reload persistence, Git sync bridge, and on-demand telemetry."* So the **daemon owns the CDP connection and channel-sync loop** while `inject.js` supplies the injection primitives — which is why hot-reload survives without touching Antigravity's ASAR. It also carries the explicit-FSM discipline (no bare-boolean loops; content-hash idempotency over wall-clock debounce).

**`src/runtime/titlebar-overlay.js` — 8,003 B.** Narrow: *"Electron native Windows titleBarOverlay synchronization (prevents dark/light race on theme switches)"*. Exports `__agPrismTitleBarOverlay` with `syncTitleBarOverlay({...opts, isDark})`, debounced on focus (`onWinFocus`) and resize (`onWinResize`, 180 ms), plus `unbindWin`. Coupling is an **Electron `BrowserWindow.setTitleBarOverlay`** call (2 refs) via a host-injected bridge; it reads `savedOpts`, `cvCtx`, `boundWin`, so it assumes an Electron host window exists. **COUPLED** (specifically Electron-Windows); only the idea transfers — sync native chrome to app theme, debounce on focus/resize, avoid the flash.

---

## 9. Lift order

**Nearly verbatim:** `motion-engine.js` → `springLinear()` alone, as a pure module. Then `v2-tokens.css` (re-scope `.ag-v2-stage`). Then `vial-core.js` via `mountPhysicalWaterVial(canvas, {getState})`, keeping the 2D fallback. Then `model-catalog.js` + `periodic-2d-*` — the schema is the prize.

**Re-derive from the maths:** `pulse-vial-bridge` (feed `fill` from your own state; drop the test-id polling and the `__agPrismMetricsCall/Resolve` global RPC). `dual-mascot-rig` (take the pixel grammar and four `*_PARTS` dicts). Effort slider (take `EFFORT_ORDER`, `EFFORT_NORM_MAP`, `effort-i18n.js`). `ui-runtime` / `cdp` / `inject` / `main.mjs` / `titlebar-overlay` — architecture reference only; the `__reactFiber$` walk is the least portable code in the repository.

**Licence:** shipping GPL-3.0-derived code makes that frontend GPL-3.0; re-deriving from the numeric constants quoted above is clean-room and safe.
