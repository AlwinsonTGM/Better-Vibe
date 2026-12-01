# Research findings — Prism-style custom frontend for Mistral Vibe

Date of investigation: session-local. Working dir: `C:\Users\PC\Documents\Vibe Better Design`.
All clones live under `_research/` (git-ignored).

---

## 1. Claim-by-claim verdicts

| # | Claim | Verdict |
|---|---|---|
| 1 | `RMvdesi/obsidian-prism` exists, GPL-3.0, CDP-injection UI layer for Google Antigravity, with `ui-runtime.js`, `sidecars/daemon/main.mjs`, 4 palettes, shallow-water "context vial", 2D periodic-table model picker, effort slider, pixel companion sprites, damped-spring motion | **MOSTLY CONFIRMED** — repo, licence, injection model, all named files and every named visual artefact exist and work as described. Three sub-claims need correction (below) |
| 2 | `abdullahatrash/vibe-mistro` exists, MIT, Electron client speaking "Agent Client Protocol" (`vibe-acp`) to Mistral Vibe CLI | **CONFIRMED** |
| 3 | `martinsbrezauckis/vibe-work` exists and talks to a `vibe-app-server` JSON-RPC 2.0 stdio protocol of `mistralai/mistral-vibe` | **CONFIRMED** |
| 4 | `mistralai/mistral-vibe` is Apache-2.0 and exposes headless protocols for custom frontends | **CONFIRMED** — and *understated*: there are **two** distinct headless protocols, both installed locally |

Nothing in the supplied analysis was invented: every repo, file, byte size and visual feature listed exists. Five corrections of fact/emphasis:

- **`ui-runtime.js` is not "the visual layer".** It is the *stateful core controller* — the last of 16 parts concatenated into Ch1 (`src/compiler/part-preprocess.cjs:38-55`). It walks the React fiber tree to find Antigravity's host store, derives conversation identity and diffs dirty flags. It has **only 6 `querySelector` calls in 151 KB**. The visual layer is elsewhere: `ripple-core.js`, `conv-aura.js`, `stream-choreography.js`, `prism-rim-canvas.js`, `crystal-prism-core.js`.
- **There are 6 theme quadrants, not 4.** `v2-tokens.css` defines 3 palette families × dark/light. The four names in the analysis are Q1/Q2/Q5/Q6; **Titanium Prism (Q3 dark / Q4 light) was omitted**.
- **The "2D periodic-table model picker"** is the default mode since v1.0.8; a 3D WebGL keyboard mode also ships (`keyboard-3d-gl.js`, 571,967 B) — so *both* exist, 2D is not the only one.
- **The pixel companions are procedural rigs, not baked sprite atlases.** No sprite-sheet generator ships. The one real baked atlas is an *environment*, not a character sheet.
- Also: the analysis implied `vibe-acp` is "the" protocol. In fact `vibe-acp` and `vibe-app-server` are **two separate executables** with very different surface area — `vibe-app-server` is dramatically richer.

---

## 2. Repo verification (GitHub API, `gh api repos/<r>`)

| Repo | License (SPDX) | Stars | Forks | Lang | Created | Last push |
|---|---|---|---|---|---|---|
| `RMvdesi/obsidian-prism` | **GPL-3.0** | 3,715 | 168 | JavaScript | 2026-11-17 | 2026-11-30 |
| `abdullahatrash/vibe-mistro` | **MIT** | 14 | 2 | TypeScript | 2026-06-29 | 2026-08-21 |
| `martinsbrezauckis/vibe-work` | **MIT** | 4 | 0 | Rust | 2026-10-14 | 2026-11-30 |
| `mistralai/mistral-vibe` | **Apache-2.0** | 5,549 | 821 | Python | 2025-12-08 | 2026-12-01 |

- https://github.com/RMvdesi/obsidian-prism — description: "Optical UI, damped-spring choreography, 512K shallow-water vial, pixel mascots & dual-mode thought suite for Antigravity (GPL-3.0)". `LICENSE` = GNU GPL v3; `NOTICE` states **GPL-3.0-only** plus a GPL §7 attribution/non-endorsement condition.
- https://github.com/abdullahatrash/vibe-mistro — `LICENSE` = "MIT License, Copyright (c) 2026 Abdullah Atrash".
- https://github.com/martinsbrezauckis/vibe-work — `LICENSE` = "MIT License, Copyright (c) 2026 Martins Brezauckis".
- https://github.com/mistralai/mistral-vibe — Apache-2.0 confirmed both on GitHub and in the installed wheel metadata (`License: Apache-2.0`, `Classifier: License :: OSI Approved :: Apache Software License`), package `mistral-vibe==3.1.5`.

### License compatibility note (matters for this repo)
This project's own root `LICENSE` is already **GPL-3.0** (675 lines, GNU GPL v3 text). So:

- **obsidian-prism (GPL-3.0-only)** — compatible with a GPL-3.0 project. Shipping derived code here is fine *provided* the `NOTICE` attribution and GPL §7 non-endorsement condition are preserved (`NOTICE` requires: derivative works stay GPL-3.0 and credit RMvdesi / Obsidian Prism plus its upstream MIT notices). Re-deriving from the numeric constants instead (spring k/c/m, shader coefficients, hex ramps) is clean-room and needs no attribution.
- **vibe-mistro / vibe-work (MIT)** — free to reuse with the copyright notice kept.
- **mistral-vibe (Apache-2.0)** — reusable, but bring its `NOTICE` and patent-grant terms; do not relicense as GPL-only without checking §3.

obsidian-prism's own `THIRD_PARTY_NOTICES.md` notes it already absorbs several MIT projects (`0DNANCY/agy-claude-style`, `ATtacK030130/antigrative-dashboard` v0.9.1) under the MIT→GPL-3.0 upward-compatibility rule.

---

## 3. The actual local Vibe CLI protocols (primary evidence, `vibe 3.1.5`)

Install: `uv tool` venv at `C:\Users\PC\AppData\Roaming\uv\tools\mistral-vibe`, site-packages at `Lib/site-packages/vibe/`. Shims in `C:\Users\PC\.local\bin\`.

`uv-receipt.toml` declares exactly three entrypoints:

```
vibe             -> C:/Users/PC/.local/bin/vibe.exe
vibe-acp         -> C:/Users/PC/.local/bin/vibe-acp.exe
vibe-app-server  -> C:/Users/PC/.local/bin/vibe-app-server.exe
```

### 3.1 `vibe --help` — no `app-server` / `acp` subcommand
Top-level subcommands are only `mcp`, `config` (`config schema`), `update`, `help`. `vibe app-server --help` and `vibe acp --help` do **not** error — they are swallowed as the positional `[INITIAL_PROMPT]`. **Do not look for these as subcommands; they are separate binaries.**

`vibe` itself is a thin Rust launcher (`vibe-rs`, referenced in `vibe/acp/entrypoint.py` via `exec_rust_cli`) that starts the Python runtime.

Headless one-shot mode exists separately: `vibe -p "..." --output {text,json,streaming}`, `--max-turns`, `--max-price`, `--max-tokens`, `--output-dir` (writes `export.json` with token usage/cost/stop reason + session journal). Documented in the repo at `docs/programmatic-mode.md`.

### 3.2 `vibe-app-server` — the rich protocol (recommended base for a full custom frontend)

```
$ vibe-app-server --help
Run the Mistral Vibe app server
  --multiplex                          Serve isolated Unified Harness connections in one stdio process.
  --additional-builtin-plugin-root PATH
```

- Transport: **JSON-RPC 2.0, NDJSON, over stdin/stdout**. Confirmed empirically by piping a request.
- Implementation: `vibe/app_server/` — **204 files**, `protocol.py` 4,396 lines, `models.py` 1,472, `session.py` 1,200.

**Empirical handshake (reproduced locally):**

Request 1 → response:
```json
{"jsonrpc":"2.0","id":"1","method":"initialize","params":{"clientInfo":{"name":"probe","version":"0"},"capabilities":{}}}
{"jsonrpc":"2.0","id":"1","result":{"serverInfo":{"name":"vibe-app-server","version":"3.1.5"},"processId":21584,"platformCredentials":false}}
```

**Two-step handshake — a real gotcha.** `initialize` alone is not enough; you must then send the `initialized` **notification**, or every later request fails:

```
{"jsonrpc":"2.0","method":"initialized","params":{}}
```

Without it: `{"error":{"code":"not_initialized","message":"initialize must be the first request"}}`.
With it, the next call reaches the router: `runtime/read` → `{"error":{"code":"conflict","message":"Start, resume, or continue a session before using this method"}}` — i.e. session lifecycle first.

Source: `vibe/app_server/server.py:2149` sets `INITIALIZE_RECEIVED`; `server.py:2163-2169` promotes to `INITIALIZED` on the `initialized` notification.

**RPC namespace (dot-free, slash-separated).** Extracted from `server.py` (~120 methods), grouped:

- Session lifecycle: `session/start`, `session/resume`, `session/continue`, `session/fork`, `session/rewind`, `session/stop`, `session/delete`, `session/list`, `session/read`, `session/compact`, `session/context/inject`, `session/settings/update`, `session/agent/update`, `session/approvalPolicy/update`
- Turns: `turn/start`, `turn/interrupt`, `turn/retry`, `turn/steer`, `turn/completed` (notification)
- Turn queue: `session/turn/enqueue`, `.../queue/edit/{start,cancel,save,abandon}`, `.../queue/{read,remove,replace,steer,resume}`
- History/events: `session/history/get`, `session/history/clear`, `session/history/list`, `events/read`, `history/entryAdded` (notification), `session/updated`
- Runtime/config: `runtime/read`, `runtime/updated` (notification), `config/read`, `config/write`, `config/reload`, `config/schema`, `config/model/write`, `config/proxy/{read,write}`, `config/fields/read`, `config/telemetry/{read,update}`
- Approvals & callbacks: `callback/result` ← answers a server→client callback; `CallbackKind = Literal["approval", "user_input", "connector_auth"]` (`_connection_protocol.py:28`)
- Review/diff: `review/*` with `ReviewTurnDiffParams/Response` (`{status, baseline, current}`), `ReviewHunksParams/Response` (`{hunks}`, structured), `ReviewMutationParams` (keep/revert)
- Agents/subagents: `agents/list`, `agents/list_configs`, `agents/install`, `agents/uninstall`, `session/subagents/*`
- Workspace: `projects/{create,link,list,remove,rename}`, `workspace/git/worktrees/{list,prune,remove,auto/update,limit/update}`, `workspace/git/checkouts`, `workspace/trust/{decision,folders/add,folders/inspect}`
- Skills/plugins/MCP: `skills/list`, `skills/local/{list,read,write,delete}`, `skills/import`, `plugins/local/list`, `plugin/reload`, `mcp/refresh`, `mcp/*`, `connector_catalog/*`
- Storage/imports: `storage/usage/*`, `storage/sessions/*`, `storage/leftovers/*`, `imports/{discover,start,read}`
- Misc: `setup/status`, `platformCredentials/headers`, `notifications/owner/pairing`, `loops/list`
- Client-side capabilities the server calls **back** on: `clientTool/readTextFile`, `clientTool/writeTextFile`, `clientTool/terminal/{create,wait,output,kill,release}` (`_connection_protocol.py:35-42`), `ClientToolCapability = {filesystem/read, filesystem/write, terminal, tools/call}`

**State richness — YES to all three probes:**
- Token usage: `SubagentUsage{input_tokens, output_tokens, cached_input_tokens, total_tokens}` (+ `costUsd`, `pricingModel`); `AgentStatsSnapshot.token_usage` (sessionTotalLlmTokens); `RuntimeSnapshot.context_window`; context breakdown module `_context_breakdown.py`. vibe-work's reducer (`crates/vw-session/src/reducer.rs:276-307`) maps these to `{inputTokens, outputTokens, totalTokens, cachedInputTokens}` + `{contextTokens, contextWindow}`.
- Approvals: first-class callback kind `"approval"`, plus `user_input` (ask-user-question) and `connector_auth`; `ApprovalPolicySummary` / `approval_policies` / `ApprovalPolicySwitchParams`; per-session approval-policy pinning.
- Diffs: `ReviewTurnDiff` (baseline+current whole files), `ReviewHunks` (structured hunks), mutations for keep/revert. No need to reconstruct diffs yourself.

### 3.3 `vibe-acp` — the editor protocol (thin, standardised)

```
$ vibe-acp --help
Run Mistral Vibe in ACP mode
  -h, --help ; -v/--version ; --setup
```

- **Agent Client Protocol** (Zed Industries), spec https://agentclientprotocol.com. Dependency pinned: `agent-client-protocol==0.11.0` (Python SDK, `github.com/agentclientprotocol/python-sdk`).
- JSON-RPC 2.0, newline-delimited, stdio. Impl `vibe/acp/agent.py` (81,453 B), `session_updates.py` (30,100 B).
- Officially documented by Mistral: `docs/acp-setup.md` — install snippet for Zed `agent_servers` `{command: "vibe-acp", args: []}` and JetBrains 2025.3+ / JetBrains `acp.json`.
- Method surface (per vibe-mistro's `docs/vibe-acp-protocol.md`, captured live against vibe-acp 2.18.0 / 2.24.1): `initialize`, `session/new`, `session/load`, `session/prompt`, `session/cancel`, `session/set_config_option` (configId = `mode` | `model` | `thinking`), legacy `session/set_mode`; `session/set_model` was **removed at 2.24.1**.
- Agent→client: `session/update` notifications discriminated by `update.sessionUpdate` ∈ `{agent_thought_chunk, agent_message_chunk, tool_call, tool_call_update, session_info_update, usage_update, available_commands_update}`; `session/request_permission` (answers `{outcome:{outcome:"selected", optionId}}`, optionIds `allow_once | allow_always | allow_always_permanent | reject_once`); `fs/read_text_file`, `fs/write_text_file` — **the client owns file I/O**.
- ACP is much thinner than app-server: no projects, no worktrees, no goals/cron, no structured hunks, no subagent roster, no MCP/plugin management. Its `usage_update` is the only telemetry.

### 3.4 `~/.vibe/config.toml` structure (keys redacted — file contains **no** API keys)

Path: `C:\Users\PC\.vibe\config.toml` (1,116 B, 74 lines). Secrets live in the OS keyring (`ai.mistral.vibe` / `vibe` services, see vibe-mistro `src/main/auth/whoami.ts`), not here.

```toml
theme = "catppuccin-frappe"
active_model = "zai-glm-5-3"
applied_migrations = ["bash_read_only_defaults_v1"]

[[models]]                       # array of model entries
name = "deepseek-v4-1-flash-1017"
provider = "mistral"
alias = "deepseek-flash"         # the alias `--model` takes
display_name = "DeepSeek V4.1 Flash 1017"
max_context_length = 1000000
thinking = "max"                 # per-model default thinking level

[tools.bash]                     # per-tool permission config
allowlist = ["ls", "grep", "git status", "..."]   # ~50 entries

[[mcp_servers]]                  # array of MCP servers
name = "chrome-devtools"
transport = "stdio"
command = "npx"
args = ["-y", "chrome-devtools-mcp@latest"]
```

Other keys exist per `vibe config schema` (JSON schema of config.toml): `default_agent`, `default_approval_policy`, `[tools.<name>].permission`, agent profiles in `~/.vibe/agents/NAME.toml`, hooks in `hooks.toml`.

`~/.vibe/` also holds: `ui_startup_config.json` (28,912 B — the TUI's own startup config, a useful shape reference), `model_catalog_cache.json`, `local_projects.toml`, `trusted_folders.toml`, `skills/`, `worktrees/`, `experiment_*_eval_cache.json`.

---

## 4. obsidian-prism — visual donor inventory

Clone: `_research/obsidian-prism` @ `bf64fdc` (`v1.0.9-beta.2`), 45 MB, 442 tracked files. Full sub-agent audit at `_research/_prism-audit.md`.

### 4.1 Architecture in one line
`cdp.js` (13,584 B) + `inject.js` (62,505 B) attach over the **Chrome DevTools Protocol** (`src/cdp/transport.cjs` — CDP WebSocket session, page-target filtering), then inject a **zero-eval LZSS-compiled** bundle. `inject.js` uses `Page.addScriptToEvaluateOnNewDocument` (persistent) plus `Runtime.evaluate` (hot). A local `sidecars/daemon/main.mjs` (3,791 B) owns the CDP connection and the channel-sync loop, which is why hot-reload survives without touching Antigravity's ASAR. `remove.js` (14,565 B) detaches.

The whole thing is a **host-parasite design**: it owns no window, no process lifecycle, no protocol. It decorates someone else's DOM and reads someone else's state.

### 4.2 Visual donor inventory

| Artefact | Path | Bytes | Donor class |
|---|---|---|---|
| Design tokens | `workbench/styles/v2-tokens.css` | 25,275 | **REUSABLE** — highest value |
| Motion / springs | `motion-engine.js` | 18,958 | **REUSABLE** — constants |
| Vial fluid maths | `vial-core.js` | 74,664 | **REUSABLE** — only 3 host refs |
| Model catalog schema | `vendor/periodic-picker/model-catalog.js` | 70,612 | **REUSABLE** |
| 2D picker | `vendor/periodic-picker/periodic-2d-{picker,view,style,sync}.js` | 35,461 / 39,730 / 38,153 / 16,439 | **REUSABLE** |
| Mascot art | `dual-mascot-rig.js` | 227,883 | art **REUSABLE**, rig coupled |
| Component styles | `workbench/styles/v2-components.css` | 111,840 | Mostly reusable, retarget selectors |
| Studio / shell styles | `studio-preview.css` / `workbench-shell.css` | 67,388 / 21,186 | Partly |
| Channel registry | `src/channels/registry.cjs` | 34,340 | Pattern reusable, code discard |
| i18n | `i18n-core.js` / `i18n-locales.js` | 4,713 / 125,656 | Reusable (9 locales) |
| Icons | `animated-icons.js` / `assets/brand-mark-svg.js` | 16,441 / 3,976 | Reusable |
| Effects | `ripple-core.js` 107,358 / `conv-aura.js` 45,086 / `prism-rim-canvas.js` 37,479 / `smooth-caret.js` 17,647 | — | Port selectively |
| Vial host glue | `pulse-vial-bridge.js` | 30,983 | **COUPLED** |
| Core controller | `ui-runtime.js` | 151,344 | **COUPLED** |
| 3D picker | `periodic-picker.js` / `keyboard-3d-gl.js` | 312,729 / 571,967 | **COUPLED** — not worth porting |
| Effort slider | `vendor/effort-slider/*` | 5,498 / 18,321 / 139,173 | **COUPLED** |
| Settings UI | `settings-panel.js` | 186,237 | Discard (feature-frozen, host-specific) |
| Host enhancers | `host-workbench-enhancer.js` 84,440 / `stream-choreography.js` 66,297 | — | Discard code |

**The architectural seam is clean:** pure maths/art modules touch almost no DOM; every `bridge` / `coexist` / `host` / `enhancer` file is exactly where Antigravity enters. Lift the first group, rewrite the second.

### 4.3 Palettes — 6 quadrants, 3 palette families

`workbench/styles/v2-tokens.css`, 693 lines, **492 declarations, 139 unique custom-property names**, at a uniform **71 tokens per full palette block** — so a palette is "copy one block and recolour".

Structure: pure CSS custom properties on **descendant-scoped `[data-palette][data-theme]` selectors, not `:root`**. Three layers: host-shaped primitives (`--background`, `--surface-1..3`), the real system (`--ag-cs-*`), and geometry/type (`--ag-v2-radius: 6px`, `--ag-v2-specular: 0.095`, `--ag-v2-border-alpha: 0.115`, `--ag-v2-glass-blur: 20px`, `--ag-v2-grain-alpha: 0.022`, `--ag-prism-strength`, concentric radius ramp `--ag-v2-r-micro|xs|sm|md|lg`, sidebar `--ag-sidebar-w: 236px` / rail 56px, Google brand accents, strict 3-tier font stack).

| Quadrant | Selector | Line | Tokens | M3 5-step tonal elevation |
|---|---|---|---|---|
| Q1 | `obsidian` / `dark` | 178 | 97 | `#09090b · #0e0e11 · #151519 · #1c1c22 · #24242c` |
| Q2 | `obsidian` / `light` = **Daylight Crystal** | 200 | 201 | `#e8eef6 · #f4f7fb · #ffffff · #edf2f9 · #ffffff` |
| Q3 | `titanium` / `dark` — **unlisted in the analysis** | 298 | 71 | — |
| Q4 | `titanium` / `light` — **unlisted in the analysis** | 394 | 52 | — |
| Q5 | `warm` / `dark` = **Warm Charcoal** | 469 | — | — |
| Q6 | `warm` / `light` = **Warm Alabaster** (also `[data-light-preset="alabaster"]`) | 563 | — | `#ebe6dc · #f6f4ee · #ffffff · #f1eee5 · #ffffff` |

Light-mode tonal ramps are **non-monotonic** — elevation is carried by shadow + border, not lightness. A fixed **172° key-light angle** recurs across every surface. Both hexes of each of the four named palettes verified present (6–11 files each).

### 4.4 Damped-spring motion — CONFIRMED, with derived physics

`motion-engine.js` opens with a frozen preset table. All six are **deliberately underdamped** (ζ 0.51–0.81): overshoot is used as a hierarchy signal, not smoothed away.

| preset | k | c | m | ω₀ | ζ |
|---|---|---|---|---|---|
| bouncy | 380 | 20 | 1.00 | 19.494 | **0.513** |
| micro | 440 | 24 | 0.85 | 22.752 | **0.621** |
| default | 380 | 26 | 1.00 | 19.494 | **0.667** |
| snappy | 420 | 30 | 0.90 | 21.602 | **0.772** |
| gentle | 260 | 26 | 1.05 | 15.736 | **0.787** |
| indicator | 430 | 32 | 0.90 | 21.858 | **0.813** |

`springLinear()` solves the ODE in closed form (three branches by ζ) and emits a CSS `linear()` easing at 40 samples — that is how real springs reach CSS without JS per frame. Motion tiers: `off | subtle | standard | ultra`.

Curves: dominant `cubic-bezier(0.16, 1, 0.3, 1)` (12×); overshoot cluster 1.24–1.4 reserved for micro-interactions; JS motion bezier `cubic-bezier(0.22, 1.25, 0.36, 1)`. Exactly **one** `--ag-spring-*` pair in CSS: `--ag-spring-sidebar-ease: cubic-bezier(0.22, 1.08, 0.36, 1)` / `--ag-spring-sidebar-dur: 300ms`; plus `--ag-ease-spring: cubic-bezier(0.34, 1.4, 0.64, 1)`. Respects reduced-motion via `src/runtime/reduced-motion-guard.js`.

### 4.5 Context vial — the shallow-water maths

**WebGL2 only** (`#version 300 es`) with a full canvas2d fallback, no WebGL1 path. A **24-node 1D shallow-water** height field plus a tilt pendulum:

```js
c2 = 380.0; damp = 2.65; restore = 26.0;   // wave
omegaT = 7.2; zetaT = 0.40;                // tilt pendulum
FIXED_DT = 1/120; GRAVITY = 460.0; WAVE_NODES = 24;
```

Derived **ω₀ ≈ 5.099, ζ ≈ 0.068** — heavily underdamped, which is why it sloshes for so long. CFL margin ≈ 9.5× (safe at 120 Hz).

**"512K" is a token budget**, not a resolution: `maxTokens = 512000`. (Minor inconsistency: `model-catalog.js` uses `524288` for the same label — 0.86 % apart.) `vial-core.js` has **3 host references total**, so it lifts almost as-is behind a `mountPhysicalWaterVial(canvas, { getState })` seam.

### 4.6 Pixel companions — procedural rigs, not atlases

`dual-mascot-rig.js` header constants: **`PX = 3`, `TICK = 100ms`**, zero outline, shade char `'s'`, 1×2 pupil `'o'`. **Four species** with per-species base phase: `SPECIES_DEF = { cat → Gemini (14), clawd → Claude (0), dragon → GPT (23), whale → DeepSeek (31) }`. Drawn procedurally on a canvas — there is **no sprite-sheet generator and no character atlas**.

The only true baked atlas is `vendor/clawd-mascot/tavern-atlas-data.js` (236,452 B): 3 webp data-URIs, `wallW: 512 / wallH: 288`, 16 prop rects — the "3D Parallax Obsidian Star Tavern Pixel Stage" *environment*. `octopath-stage-webgl.js` (83,926 B) renders it.

### 4.7 Antigravity coupling — what actually binds it

Not `window.agy*` globals (there are **zero**). Coupling is the **React fiber bridge**: `__reactFiber$*`, `memoizedProps.store.getState`, `getCascadeTrajectory`, `convoState → cascadeId`. Plus **31 `.agy-*` classes** and host test-ids `conversation-view`, `agent-input-box`, `model-selector-panel`, `context-percent`, `context-tokens`, `five-balance`, `week-balance`, `tps`.

- **Effort slider** (`vendor/effort-slider/`): no IPC — it *synthesises* host DOM events against `[data-testid="model-selector-effort-group"]`, `-effort-option`, `-item`, `-orchestrator`, `-panel` (5 `dispatchEvent`, 3 `MouseEvent`, 3 `PointerEvent`, one fiber read). `KNOB_RADIUS = 14`. Registers `window.AntigravityCodexEffortSlider`. **Idea reusable, code not.**
- **`pulse-vial-bridge.js`**: bound to host quota telemetry globals `agPulseHost`, `__agPulseExternalBridge`, `__agPrismMetricsCall/Resolve`.
- **`ui-runtime.js`**: the 151 KB stateful core controller (Ch1 part 16 of 16). Its `__agPrism`, `__agCs*` globals are its **own** namespaced runtime, not the host's — but it still reads Antigravity's fiber tree to work at all. **Discard, keep the architecture lesson.**

**Microkernel confirmed:** `src/channels/registry.cjs` (34,340 B) `CHANNEL_STATIC_SPECS`, **17 on-demand channels Ch2–Ch17**. The `< 390 KB Ch1` budget is a hard gate: ceiling `< 390,000 B`, ratchet `≤ 389,200 B`, measured `auto = 378,896 B`, enforced by `test/gates/bundle-budget.test.mjs`.

### 4.8 Verdict on reuse

Treat obsidian-prism as a **design-token + motion + shader-maths + procedural-art donor**, not a code base. Lift `v2-tokens.css` (recolour one 71-token block per palette), the six spring presets and `springLinear()`, the vial fluid constants, `model-catalog.js`'s model schema and the four-species rig parameters; rewrite every DOM touch, every bridge and the whole injection layer.

## 5. Fork-base comparison

| | **vibe-mistro** | **vibe-work** | **obsidian-prism** (not a fork base) |
|---|---|---|---|
| Stack | Electron 42 + React 19 + Vite (`electron-vite`) + Tailwind 4 + Lexical editor + xterm + `@pierre/diffs` + bun workspaces | **Tauri 2.12** (Rust) + React/Vite UI (`ui/`), pnpm; **36 Rust crates** `vw-*` | raw JS injected over CDP |
| Protocol | **`vibe-acp`** — ACP JSON-RPC 2.0/NDJSON stdio | **`vibe-app-server`** — JSON-RPC 2.0/NDJSON stdio (`crates/vw-rpc`, `Connection` per process, `Multiplexer` for `--multiplex`) | none (parasitic DOM) |
| Client impl | `apps/desktop/src/main/acp/client.ts` (6,945 B) — "Minimal JSON-RPC 2.0 client over stdio" | `crates/vw-rpc` — NDJSON framing, request/response matching, server→client requests, notification fan-out, typed timeouts | — |
| License | MIT | MIT | GPL-3.0-only |
| Vibe version targeted | minimum **2.24.x**; verified against `vibe-acp` 2.18.0 → 2.24.1 | **built for Vibe 3.1.5 on Python 3.14.8** — *exactly the local install* | Antigravity v2.34–v2.36 |
| Size | `apps/desktop/src` ≈ 4.4 MB (main 1.8 MB, renderer 2.4 MB, shared 224 KB) | ~36 crates + `ui/`; the largest and most complete | 45 MB, 442 files |
| Renderer structure | `src/renderer/src/{App.tsx, auth, bots, connection, conversation/{items}, editors, git, lib, routines, search, settings, shell/{workspace-nav}, side-panel, skills, ui}` | `ui/src` + Tauri `app/` | n/a |
| Token usage in UI | yes — `renderer/src/conversation/context-usage.ts`, `reducer.ts` | yes — `vw-session/src/reducer.rs:276-307` maps `AgentStatsSnapshot.token_usage` + `context_usage` | quota dashboard (host telemetry) |
| Approvals | `session/request_permission`, 4 optionIds | Vibe's own approval cards via `callback/result`, callbackKind `approval`; diffs shown before answering | n/a |
| Diff views | `@pierre/diffs` + `tool_call` payloads only (**no structured hunks in ACP**) | **structured**: `ReviewHunks` / `ReviewTurnDiff`; `vw-changes` crate, keep/revert, line comments | inline-diff vendor dir |
| Breadth | chat, bots, routines, skills, git, settings, editors | + projects, worktrees, terminal, app preview, agent-driven browser, encrypted vault, video review, voice, GH broker, market | themes only |
| State richness verdict | adequate for a chat client; thin for a workbench | **richest** — the protocol exposes tokens, cost, approvals, hunks, subagents, goals, cron, projects, worktrees | n/a |

**Comparison observations (facts, not a recommendation):** `vibe-app-server` is the only base that can populate a Prism-grade UI without faking state — it is where tokens/cost/context-window, approvals, structured hunks, subagents, projects and worktrees come from. `vibe-acp` yields a chat-shaped app (chunks, tool calls, `usage_update`, permissions) with no workbench state; it is roughly an order of magnitude smaller to integrate. `vibe-work` is the most complete worked example of driving `vibe-app-server` — its crate doc-comments cite exact Vibe source locations (e.g. `vibe/app_server/models.py:959-1082`, `protocol.py`, `mcp_catalog.py:274-293`), which makes it usable as a spec cross-reference. `vibe-mistro`'s ACP client (`client.ts`, ~7 KB) is the most readable ACP reference. Neither app implements anything resembling Prism's optical layer; the visual donor is entirely obsidian-prism.

---

## 6. Open questions / not verified
- Did not execute a full `session/start` → `turn/start` round trip (would create session state and consume API credit); the transport, handshake and error taxonomy were verified up to that boundary.
- `session/cancel` shape in ACP is flagged "unverified" by vibe-mistro itself.
- `--multiplex` channel semantics of `vibe-app-server` read from source (`vibe/app_server/multiplex.py`, vibe-work's `Multiplexer`), not exercised.
