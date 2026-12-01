# Better-Vibe v2 — full Prism build: custom chrome, dropdown picker, springs, companions, effort, parallel sessions

Status: **build in progress** · Branch: `feature/prism-v2` (stacked on `feature/prism-v1`) · License: GPL-3.0

## Settled decisions (v2 grilling)

| Decision | Choice |
|---|---|
| Shell | Keep the desktop app; strip the OS window frame (frameless Electron) and draw a **custom top chrome bar** modeled on the official Vibe Desktop main screen: hamburger + sidebar toggle + back/forward + search (left), thread tabs (center-left), status pill + git branch chip (right), window controls min/max/close (far right) — all in Prism tokens |
| Model picker | **Remove the 2D periodic table** (a Gemini-models metaphor); replace with a **faceted dropdown panel** opening from the model chip in the composer toolbar |
| Scope | **All four phase-2 items**: damped-spring motion, pixel companions, thinking-effort control, parallel side-by-side sessions |
| Bug investigation | Code-side diagnosis done by the orchestrator; visual confirmation via GLM 5.3 Flash image pass (reference screenshots: `~/AppData/Roaming/le-chat-desktop/code-attachments/77a7c0db-75ce-d6a9-ba95-63d963faa9d8/263a89bf-382b-4ae4-b127-c9d097411503/`) |

## Diagnosed bugs (fixed in this build)

1. **Vial renders as an unpainted white box.** The screenshot's white 60×137 box IS the vial canvas (width 60 → height = round(60×220/96) = 137). `apps/desktop/src/renderer/src/vial/Vial.tsx` has no failure state: when `mountPhysicalWaterVial` cannot get a WebGL2 or 2D context (GPU blocklist/driver issue), an empty canvas remains. Fix: detect init failure and render a styled "vial unavailable" state (static etched glass, no white box); surface the reason in `data-vial-renderer`.
2. **Fresh-session label reads `CONTEXT — / 1,048,576 0% model limit`.** By-design fallback (`vial-state.ts:152` `windowFromFallback`) but bad design: shows the catalog max (1,048,576 — the config.toml override of 1,000,000 did not apply on this path) plus a confusing "0%". Fix: pre-usage label shows the config's `max_context_length` (no percent, no "model limit" italic unless it truly is the model's raw limit); once `usage_update` arrives, switch to the effective window permanently.

## Donor facts for the new zones (from `docs/research/obsidian-prism-visual-audit.md`)

- **Springs** (`_research/obsidian-prism/motion-engine.js`, 18,958 B, REUSABLE): six underdamped presets — bouncy k380/c20/m1, micro 440/24/0.85, default 380/26/1, snappy 420/30/0.9, gentle 260/26/1.05, indicator 430/32/0.9 — and `springLinear()`, which solves the spring ODE in closed form (three branches by ζ) and emits CSS `linear()` easing at 40 samples. Motion tiers `off | subtle | standard | ultra`. Dominant curve `cubic-bezier(0.16, 1, 0.3, 1)`; `--ag-ease-spring: cubic-bezier(0.34, 1.4, 0.64, 1)`. Guard everything with `prefers-reduced-motion`.
- **Pixel companions** (`_research/obsidian-prism/dual-mascot-rig.js`, 227,883 B — art REUSABLE, rig host-coupled): procedural rigs, NOT sprite atlases. `PX = 3`, `TICK = 100ms`, zero outline, shade char `'s'`, 1×2 pupil `'o'`; four species `SPECIES_DEF = { cat: 14, clawd: 0, dragon: 23, whale: 31 }` (base phases). Rewrite the rig against app agent state (idle / streaming / waiting for approval); keep the procedural art.
- **Chrome reference** (user screenshot, Vibe Desktop main screen): nav icons, one tab with project/thread title + chevron, "Local"-style status pill with monitor icon, git-branch chip (`feature/prism-v1 → master`), window controls. Frameless Electron: `frame: false`, drag regions via `-webkit-app-region`, window controls over IPC (`minimize`/`maximize`/`close`), double-click title area to maximize.
- **Effort control**: ACP `session/set_config_option` with configId `thinking` (values per model; `session/set_model` is gone). Model values come from `configOptions[id="model"]`; per-model thinking levels from config.toml.
- **Parallel sessions**: ACP supports `session/new` / `session/load` per connection; Mistro has durable threads as a list. v2 shows side-by-side session panes; the chrome tab strip IS the session list.

## Ticket map

| # | Ticket | Blocked by |
|---|---|---|
| B1 | Vial failure state + context label redesign | — |
| V1 | Frameless window + custom chrome bar | — |
| V2 | Replace periodic picker with faceted dropdown | — |
| V3 | Damped-spring motion system | — |
| V4 | Pixel companions above the composer | — |
| V5 | Thinking-effort control in the composer toolbar | V2 |
| V6 | Parallel side-by-side sessions + tab strip wiring | V1 |
| V7 | Integration: end-to-end smoke, code review, GLM image verification | B1, V1–V6 |

Workers: DeepSeek V4.1 Flash 1017 (high/max) implement the tickets; GLM 5.3 Flash performs the image-understanding pass in V7 (screenshots vs the reference design). File-zone ownership keeps the five unblocked tickets parallel in one checkout.

## Out of scope (v3 candidates)

3D keyboard picker, app-server migration (structured diffs, approval cards, worktrees), macOS/Linux packaging, per-restart model persistence (product decision pending: ACP session state vs writing `config.toml`'s `active_model`).
