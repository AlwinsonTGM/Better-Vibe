# Better-Vibe

A desktop client for the [Mistral Vibe](https://docs.mistral.ai/vibe/code/cli/install-setup) CLI,
carrying Obsidian Prism's optical design: six faceted smoked-glass palettes, a shallow-water context
vial above the composer, and spring choreography on everything you press.

**Not affiliated with Mistral AI.** Better-Vibe is an independent, GPL-3.0 client for the CLI you
install and sign into yourself.

## What it is

A **thin orchestrator**. It spawns and supervises the locally installed `vibe-acp` (Agent Client
Protocol — JSON-RPC 2.0 over stdio), sends prompts, renders the streamed output, serves the agent's
file I/O and answers its permission requests — locally, or on a configured `ssh` host, in which
case the transport and the file I/O simply cross the wire. The model loop, tool selection and code
intelligence stay in Vibe: this app has no language server and no embedded model.

```text
you ──▶ Better-Vibe (Electron + React) ──ACP over stdio──▶ vibe-acp ──▶ Mistral's Vibe backend
```

## Screenshots

Every still is the built app, captured by
[`apps/desktop/e2e/readme-capture.spec.ts`](apps/desktop/e2e/readme-capture.spec.ts) against the
scripted test agent — not a mock-up. Captions describe what the frame contains.

![The session stage in liquid glass](docs/screenshots/00-new-chat-hero.png)
*The session stage (1.3.0): the cold open IS the new-session screen — the Mistral mark in
liquid glass over the palette's own aurora, the greeting line with its live host and project
chips ("…let's start a [local session] in [project] ×"), and a composer with the model
dropdown. The agent pre-warms behind it; no thread exists until the first prompt.*

![Obsidian Dark — a full turn](docs/screenshots/01-hero-obsidian-dark.png)
*Obsidian Dark, the flagship quadrant: one turn, the streamed reply, and the composer's mode, model
and effort chips — the composer card is the same glass as the hero's.*

![Daylight Crystal — the same conversation in light](docs/screenshots/02-light-daylight-crystal.png)
*The same conversation in Daylight Crystal (Obsidian light) — one of the six quadrants.*

![Split view with the divider between the columns](docs/screenshots/03-split-view.png)
*Split view: two columns on one workspace, with the draggable divider between them.*

![The model dropdown](docs/screenshots/04-model-dropdown.png)
*The model dropdown, opened from the composer. Each row states its context window.*

![The reasoning-effort panel](docs/screenshots/05-effort-control.png)
*The reasoning-effort control's panel: the session's own levels, annotated from your model
catalogue.*

![The update chip in the sidebar](docs/screenshots/06-update-chip.png)
*The update chip in the sidebar's bottom band, after a background download finishes (driven here
against a local stub feed).*

![The context vial above the composer](docs/screenshots/07-context-vial.png)
*The context vial above the composer, reading 1,234 of 200,000 tokens after this turn, next to the
pixel companion — the stage's collapse toggle sits at the end of the row.*

![The context stage floating over the transcript](docs/screenshots/08-context-stage.png)
*The context stage (1.2.0), dragged out of the flow into a floating glass panel — the vial, its
reading, the pixel companion and the pin that returns it above the composer, wherever you drop
it. The placement is remembered per pane, and the toggle collapses the tube to a one-line
reading when you want it small.*

Re-capture them with `bun run build && bunx playwright test readme-capture` in `apps/desktop`.

## What shipped

- **The session stage (1.3.0)** — New chat lands on the official-style new-session screen: the
  greeting line with live chips (*"Evening, let's start a [local session] in [project] ×"*), a
  model dropdown bound to the project's standing pick, and none of the old hint text. A thread
  only exists once the first prompt is sent, and the agent pre-warms at launch so it never makes
  you wait.
- **SSH session hosts (1.3.0)** — the host chip's menu admits `ssh` hosts from your
  `~/.ssh/config`: the agent runs ON the other machine, over the same ACP transport, with file
  I/O answered remotely. A host whose agent lives inside a container (`proot`-style) declares a
  shell command and everything — session, probe, file I/O — runs inside it. Verified against a
  real Termux/Ubuntu phone.
- **Remote control (1.3.0)** — Settings → Remote control serves a phone-shaped web page over
  the LAN or your tailnet: session status, live transcripts, and sending prompts from the
  couch. Token-authenticated, off by default, bound only while enabled.
- **Liquid glass everywhere** — the 1.1.0 pass turns the interface into Apple-style Liquid Glass
  ([glisse](https://github.com/0kzh/glisse), MIT): a new-chat hero with the Mistral mark in glass
  over a palette-aware aurora, a composer there that starts chatting immediately, and glass buttons,
  fields, popups, dialogs, cards and the chrome bar — all themed through the same Prism tokens, with
  the sidebar keeping its palette identity.
- **Six-palette Prism theme** — Obsidian Dark / Daylight Crystal, Titanium Indigo / Titanium Nebula,
  Warm Charcoal / Warm Alabaster, plus a light/dark/system preference. Components read semantic
  tokens; the only place a colour is written down is the palette layer itself (and `bun run lint`
  enforces that).
- **Context vial** — a shallow-water tube above the composer whose level is the session's live
  context usage (a GL simulation, with a 2D fallback).
- **Context stage (1.2.0)** — the vial and the pixel companion as one draggable, toggleable unit.
  Grab it and it floats in a glass panel anywhere in the window (the placement is remembered per
  pane); the toggle on it collapses the big tube to a one-line reading and back; the pin returns
  it above the composer. A collapsed stage mounts no canvas at all.
- **First-open speed (1.2.0)** — the renderer is code-split: the terminal, the git panels, the
  search palette, Settings, Skills and the Bots/Routines forms lazy-mount on first use instead of
  all evaluating at launch, cutting the startup bundle by a quarter (5.5 MB → 4.2 MB).
- **Model dropdown and effort control** — the session's configured models and reasoning levels,
  switched over ACP (`session/set_config_option`), with one shared ruling for what a context window
  means wherever it is printed.
- **Frameless chrome bar** — a branch chip (`branch → upstream`), a connection status pill, and
  thread tabs across the top.
- **Split view** — two columns side by side; alt-click (or middle-click) a tab to send it into the
  other column, and drag the divider to resize.
- **Spring motion** — the Obsidian Prism motion engine (closed-form spring solver, four tiers, and
  a reduced-motion veto that outranks all of them), applied to presses, panel arrivals and group
  entrances.
- **Pixel companion** — the procedural pixel whale above the composer, with three other species to
  pick from.
- **Terminal, git and approvals** — a real PTY, a changes/diff/commit/PR panel, and inline cards for
  the agent's permission requests.
- **One-click auto-update chip** — see [Updates](#updates).
- Also: `⌘K` search, a Skills browser, Bots, side threads, image attachments and slash commands.

## Requirements

- **The Mistral Vibe CLI installed** so that `vibe` and `vibe-acp` are on `PATH`, signed in (run
  `vibe` once). The app detects a missing CLI and points you at the guide instead of failing quietly.
- **[Bun](https://bun.sh) 1.4+** — only to build or run from source.

## Install

Grab the artifact for your platform from the
**[latest release](https://github.com/AlwinsonTGM/Better-Vibe/releases/latest)**.

| Platform | Download | Notes |
|---|---|---|
| Windows x64 | [`Better-Vibe-x64.exe`](https://github.com/AlwinsonTGM/Better-Vibe/releases/latest/download/Better-Vibe-x64.exe) | NSIS, one-click, per-user install (no admin). Unsigned, so SmartScreen shows "unknown publisher": **More info → Run anyway**. |
| Linux x64 | [`Better-Vibe.AppImage`](https://github.com/AlwinsonTGM/Better-Vibe/releases/latest/download/Better-Vibe.AppImage) · [`Better-Vibe.deb`](https://github.com/AlwinsonTGM/Better-Vibe/releases/latest/download/Better-Vibe.deb) | `chmod +x` the AppImage and run it, or `sudo apt install ./Better-Vibe.deb`. |
| macOS arm64 | [`Better-Vibe-arm64.dmg`](https://github.com/AlwinsonTGM/Better-Vibe/releases/latest/download/Better-Vibe-arm64.dmg) | Unsigned, so Gatekeeper blocks the first launch. Open it once with **right-click → Open**, or clear the quarantine flag first: `xattr -dr com.apple.quarantine /Applications/Better-Vibe.app`. |

No signing credentials exist for this project yet, so all three platforms ship unsigned; the notes
above are the whole workaround. The release notes repeat them.

## Updates

Packaged builds check GitHub Releases on launch and every four hours, download in the background,
and show a chip at the bottom of the sidebar once the download is ready. Click it to restart into
the new version; ignore it and the update installs the next time you quit. Nothing restarts under
you.

The Windows (NSIS) and Linux (AppImage) builds self-update; a `.deb` install defers to your package
manager, and re-downloading a `.dmg` is the fallback whenever an in-place install does not take. The
whole chain — packaged build, stub feed, download, chip — was verified on Windows for this release.

## What this app does with your Mistral access

- **Vibe holds the credentials.** The app never asks you for a key and never stores one. The only
  thing it asks Mistral for itself is the plan badge beside your account: it **reads the key Vibe
  stored, uses it for one request, and never stores, logs or transmits it**.
- **`vibe-acp` is the only model path.** Inference happens inside Vibe, which keeps your usage on
  the **Vibe allowance** rather than the (much smaller) API pool. The app never points anything at
  `api.mistral.ai` for inference, and it offers no field to paste an API key into — there is nothing
  to "optimise" here.
- The reasoning behind these claims, clause by clause, is in
  [`docs/research/mistral-tos-api-compliance.md`](docs/research/mistral-tos-api-compliance.md). It is
  research, not a legal opinion.

## Legal

- **GPL-3.0** — see [`LICENSE`](LICENSE).
- Third-party code and its licences: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). The shell is
  vendored from [vibe-mistro](https://github.com/abdullahatrash/vibe-mistro) (MIT); the visual design
  and motion engine are adapted from [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)
  (GPL-3.0-only), with the donor's attribution terms preserved under
  [`docs/licenses/obsidian-prism/`](docs/licenses/obsidian-prism/); the liquid-glass material is
  [glisse](https://github.com/0kzh/glisse) (MIT, © Kelvin Zhang).
- Mistral, Vibe and the Mistral name are trademarks of Mistral AI. This project is not affiliated
  with, endorsed by or sponsored by Mistral AI.

## Development

Bun-workspaces monorepo: the app is `apps/desktop`, the marketing page `apps/web`. Read
[`AGENTS.md`](AGENTS.md) before changing anything, and
[`docs/specs/prism-v1.md`](docs/specs/prism-v1.md) before changing anything visual.

```bash
bun install && bun run dev          # the app with HMR
bun run typecheck && bun run build  # the gates
bun run test                        # vitest (apps/desktop)
bun run lint                        # eslint + the theme-token check
bun run test:e2e                    # Playwright against the BUILT app (build first)
bun run dist:win                    # packaged Windows build (also dist / dist:linux)
```

```text
apps/desktop        the Electron app — main / preload / renderer (React 19, Tailwind 4)
apps/web            the marketing page (Astro)
docs/specs          the wave specs (prism-v1…v4)
docs/research       the protocol and ToS research the claims above rest on
docs/screenshots    the gallery above, produced by the capture spec
docs/adr            architecture decisions inherited with the vendored shell
docs/vendor         upstream vibe-mistro docs, unmodified
```

## Status

**1.4.1 shipped.** The Prism waves (theme, vial, model picker, motion, split view) are done. The
1.1.0 liquid-glass pass rebuilt the new-chat screen — the Mistral mark in glass, a time-of-day
greeting, and a composer that starts a chat the moment the app opens — then carried the same
material through the whole ui kit. 1.2.0 made the context vial and the pixel companion a
draggable, toggleable stage and split the renderer bundle so the app opens faster. 1.3.0 turns
that cold open into the session stage: New chat lands on the greeting screen with live host and
project chips, the agent pre-warms behind it, and no Thread exists until the first prompt.
Session hosts reach `ssh` machines — a remote agent over the same ACP transport, file I/O
answered remotely — and Settings → Remote control serves a token-authed phone page over the LAN
or your tailnet. 1.4.0 mounts the session bar's own composer on that stage — the permission Mode
picker, the model dropdown, reasoning effort, and image attach/paste/drag, with picks cached
against the thread the first prompt mints — and removes the floating context window: the vial
and the companion stay docked above the composer, collapse toggle intact. 1.4.1 fixes the Windows
"Not Responding" freeze by switching workspace file watching to native recursive `fs.watch` and
batching SQLite transcript and FTS5 writes. The app packages for all three platforms and
self-updates on Windows and Linux. The wave specs live in [`docs/specs/`](docs/specs/).
