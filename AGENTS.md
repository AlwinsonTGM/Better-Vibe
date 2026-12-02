## What this repo is

Better-Vibe: a desktop client (Electron 42 + React 19 + electron-vite + Tailwind 4) for the
Mistral Vibe CLI, driving the locally installed `vibe-acp` over the Agent Client Protocol.
Bun-workspaces monorepo — the app is `apps/desktop`, the marketing page `apps/web`; every
`src/...`, `e2e/...`, `scripts/...` and config path in upstream docs is relative to
`apps/desktop/`. Read `docs/specs/prism-v1.md` before changing anything visual.

Vendored from `vibe-mistro` (MIT): the shell, `docs/adr/`, and the upstream project docs kept
unmodified in `docs/vendor/vibe-mistro/` (that `AGENTS.md` describes the shell's architecture in
detail — still accurate for `src/main`). Protocol surface: `docs/vibe-acp-protocol.md`.

- Never reimplement agent capabilities here: no language server, no embedded model. The app
  spawns/supervises `vibe-acp`, sends prompts, renders streamed output, serves its file I/O and
  answers its permission requests.
- `_research/` holds read-only donor clones (git-ignored). Never modify anything under it.

```bash
bun install && bun run dev          # app with HMR
bun run typecheck && bun run build  # the gates
bun run test                        # vitest — green on Windows; 20 win32-only skips, see below
bun run test:e2e                    # Playwright against the BUILT app (build first)
```

On Windows the suite runs green. 20 `src/main` tests are skipped via
`skipIf(process.platform === 'win32')`, each with an inline reason: symlink-fixture
creation (needs Developer Mode/admin) and POSIX-only `O_NOFOLLOW`/ELOOP semantics.
They still run on POSIX/CI. Treat a red Windows run as a real regression — the platform
skips are the only expected absences.

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, driven with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles use their default label names. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
