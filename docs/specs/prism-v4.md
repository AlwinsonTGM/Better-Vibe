# Prism v4 — the 1.0.0 release wave

Spec for the v4 wave. Everything here builds on `feature/prism-v2` (v2 shipped, epic #7;
v3 shipped, epic #18; the residue is closed). Read `docs/specs/prism-v1.md` first for
anything visual, and `docs/research/mistral-tos-api-compliance.md` for the legal ground
this wave stands on.

## The gap v4 closes

The app is finished but nothing has shipped. The updater chain is vendored and wired
(#270, ADR-0018): main polls GitHub Releases every 4 h, downloads in the background,
and a sidebar chip — `shell/UpdateReadyChip.tsx` — restarts into the release on one
click (and installs on quit even if ignored). Windows NSIS packaging landed
(`ec60832`), and `dist/` holds a working `Better-Vibe-x64.exe`. But the chip has never
been SEEN: it predates the theme, no Prism styling pass ever touched it, and the dev
builds the waves tested with run updater-off. The README still describes v1 (a
periodic-table picker that no longer exists, "Windows not wired yet", and a
credentials claim the ToS research corrected). The GitHub repo is public but EMPTY —
issues only, no code pushed, no releases. Nothing is versioned at 1.0.0.

## Decisions (the user's, this wave)

- **Release now.** Ship v1.0.0 with the honest-claims README + "Not affiliated with
  Mistral AI" disclaimers; the §2.2(i) authorization question stays flagged in the
  epic for the user's email to Mistral (the research doc names the mechanism).
- **All three platforms.** Windows NSIS (verified here), Linux AppImage + .deb
  (cross-built), macOS arm64 as the toolchain allows from Windows (unsigned — the
  release notes document the Gatekeeper steps). No signing credentials exist anywhere.
- **The line ships as `main`** — the repo's default-branch setting, the CI gates
  (`.github/workflows/gates.yml`) and the updater dialog copy all expect `main`.
  `master` is an ancestor of the release tip and stays local.

## Tickets

| id | ticket | blocked-by |
|---|---|---|
| U1 | The update chip earns its Prism look; a packaged Windows build proves the chain to `ready` via the mock feed | — |
| U2 | The legal layer — in-app About (version · GPL-3.0 · not affiliated), LICENSE + THIRD_PARTY_NOTICES inside the artifacts, notices currency | — |
| U3 | README rewritten with committed screenshots from the actual app + the capture spec that produces them | U1 |
| I2 | Integration + release: gates, three-platform artifacts, push `main`, tag v1.0.0, the GitHub Release, a real-feed update verification, GLM vision pass, epic close | U1, U2, U3 |

## Rulings

- **One click, preserved.** Chip click → `quitAndInstall`; ignoring it installs on
  quit. That is the vendored behavior — keep it, don't redesign it. The wave's UI work
  is the chip's LOOK, not its flow.
- **Chip styling.** Read `docs/specs/prism-v1.md` first. The chip must hold the Prism
  look across all six palettes + light. It renders in the sidebar's pinned bottom band;
  the v3 micro-interaction springs already apply (it is a Button host).
- **Mock feed, not GitHub.** `VIBE_MISTRO_UPDATE_URL` + a static generic feed
  (version `9.9.9`, the sha512 of the real exe) drives the packaged `win-unpacked` app
  to `ready` without touching GitHub. The click is pinned at unit seams. The REAL
  chain — an installed `0.9.0` updating into the published `1.0.0` on the live feed —
  is the integrator's post-release verification.
- **README honesty (from the research).** The credentials sentence: the app "reads the
  key Vibe stored, uses it for one request, and never stores, logs or transmits it."
  The allowance note: `vibe-acp` is the only model path, which keeps usage on the
  Vibe allowance; never point anything at `api.mistral.ai`. And "Not affiliated with
  Mistral AI" appears in the README itself, not only the web footer.
- **Screenshots.** Committed under `docs/screenshots/`, captured from the BUILT app.
  DeepSeek never judges an image; the GLM vision pass at I2 does.

## Mandates (unchanged from v2/v3)

- **DeepSeek 4.1 Flash 1017 (Mistral hosted)** implements every ticket.
- **GLM 5.3 Flash (Mistral hosted)** looks at every image. DeepSeek never looks at one.
- Checkpoint commits per slice, `V4: <lowercase summary>` + the Mistral Vibe trailer.
  Workers never push. No `@ts-ignore` / `@ts-expect-error` / `eslint-disable` / `as any`.
- Gates per ticket: `bun run typecheck`, `bun run lint`, the ticket's tests; integration
  adds `bun run build`, `bun run test`, `bun run test:e2e` (build first).
