# Better-Vibe v1 — an Obsidian Prism–style frontend for Mistral Vibe

Status: **v1 complete (T0–T4 landed, not yet pushed)** · Branch: `feature/prism-v1` · License: GPL-3.0 (repo root)

## Goal

A daily-drivable Electron desktop client for the Mistral Vibe CLI whose UI carries Obsidian
Prism's signature optical design: faceted smoked-glass themes, a shallow-water "context
vial" above the composer, and a 2D periodic-table model picker.

## Settled decisions (from grilling)

| Decision | Choice |
|---|---|
| Base shell | Fork `abdullahatrash/vibe-mistro` (MIT, Electron 42 + React 19 + electron-vite + Tailwind 4), vendored into this repo |
| Protocol | `vibe-acp` (Agent Client Protocol, JSON-RPC 2.0 NDJSON over stdio), local `vibe-acp` 3.1.5. Keep the ACP client behind a thin seam so v2 can swap to `vibe-app-server` |
| Visual donor | `RMvdesi/obsidian-prism` (GPL-3.0-only) code reused directly; NOTICE attribution preserved in `THIRD_PARTY_NOTICES.md` |
| v1 scope | Theme system (all 6 palette quadrants) · context vial · 2D periodic model picker. Springs/pixel companions/effort slider/3D picker = phase 2 |
| Default theme | `obsidian` / `dark` (Obsidian Dark) |
| Layout | Single session at a time, Mistro's thread list |
| Done bar | App launches, connects to the user's real vibe login, model picked from the 2D grid, prompt sent, streamed responses + tool activity visible, vial reflects live usage, all 6 themes switch |

## Facts this build rests on

From `docs/research/frontend-protocol-findings.md` and
`docs/research/obsidian-prism-visual-audit.md` (primary-source verified 2026-12-01):

- `vibe-acp` 3.1.5 ships locally as `vibe-acp.exe`. Model switching goes through
  `session/set_config_option` with configId `model` | `mode` | `thinking`
  (`session/set_model` was removed at 2.24.1).
- ACP telemetry: `usage_update` notifications carry token counts; context-window size
  comes from the model entry's `max_context_length` in `~/.vibe/config.toml`
  (`[[models]]` array: name, alias, display_name, max_context_length, thinking).
- obsidian-prism visual donor lives locally at `_research/obsidian-prism`
  (git-ignored shallow clone @ `bf64fdc`, v1.0.9-beta.2). Highest-value reusable files:
  - `workbench/styles/v2-tokens.css` — 6 palette quadrant blocks (obsidian/titanium/warm × dark/light) on `[data-palette][data-theme]` selectors, 71 tokens per block, plus glass/radius/specular tokens (`--ag-v2-specular: 0.095`, `--ag-v2-border-alpha: 0.115`, `--ag-v2-glass-blur: 20px`, `--ag-v2-grain-alpha: 0.022`)
  - `vial-core.js` — 24-node 1D shallow-water sim, WebGL2 (`#version 300 es`) with canvas2d fallback, only 3 host references; expose as `mountPhysicalWaterVial(canvas, { getState })`. Constants: `c2=380, damp=2.65, restore=26, omegaT=7.2, zetaT=0.40, FIXED_DT=1/120, GRAVITY=460, WAVE_NODES=24`
  - `vendor/periodic-picker/periodic-2d-{picker,view,style,sync}.js` + `vendor/periodic-picker/model-catalog.js` — 2D periodic model picker + model schema
  - `motion-engine.js` — six underdamped spring presets (k/c/m) and `springLinear()`, which solves the spring ODE in closed form and emits CSS `linear()` easing (needed in phase 2, but the seam is cheap to include now)
- Discard from the donor: all CDP injection (`cdp.js`, `inject.js`, `remove.js`), sidecars, `ui-runtime.js`, `pulse-vial-bridge.js`, host enhancers, 3D picker, effort slider, settings-panel.js. Every `bridge`/`coexist`/`host`/`enhancer` file is Antigravity-coupled.
- vibe-mistro clone lives locally at `_research/vibe-mistro` (@ `08bd4b6`, MIT). ACP client
  reference: `apps/desktop/src/main/acp/client.ts` (~7 KB). Context usage already derived
  in `apps/desktop/src/renderer/src/conversation/context-usage.ts`.

## Ticket map

| # | Ticket | Blocked by |
|---|---|---|
| T0 | Vendor Mistro shell; app builds + launches + talks to vibe-acp | — |
| T1 | Faceted theme system (6 quadrants, default obsidian/dark) | T0 |
| T2 | Shallow-water context vial above the composer | T0 |
| T3 | 2D periodic model picker bound to configured models | T0 |
| T4 | Integration: end-to-end smoke on `feature/prism-v1` + code review | T1, T2, T3 |

Tickets live in GitHub Issues (`AlwinsonTGM/Better-Vibe`) with native blocking edges.
Each ticket is self-contained; implementers work on `feature/prism-v1` in the shared
checkout with strict file-zone ownership.

## Licensing

- Combined work ships GPL-3.0 (repo `LICENSE`).
- `THIRD_PARTY_NOTICES.md` must credit: vibe-mistro (MIT, © 2026 Abdullah Atrash),
  obsidian-prism (GPL-3.0-only + NOTICE §7 attribution/non-endorsement terms,
  RMvdesi), and any upstream MIT notices obsidian-prism itself absorbs.

## Out of scope (phase 2)

Damped-spring motion tier UI, pixel companions, effort slider, 3D picker, parallel
session panes, app-server migration (diffs/approval cards/worktrees), publishing.
