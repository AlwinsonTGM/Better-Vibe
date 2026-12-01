# Better-Vibe

A desktop client for the [Mistral Vibe](https://docs.mistral.ai/vibe/code/cli/install-setup) CLI,
carrying Obsidian Prism's optical design: faceted smoked-glass themes, a shallow-water context
vial, and a 2D periodic-table model picker.

It is a **thin orchestrator**: it drives the locally installed `vibe-acp` (Agent Client
Protocol — JSON-RPC 2.0 over stdio) and renders its output. The model loop, tool selection and
code intelligence stay in Vibe. Authentication is delegated to Vibe entirely — sign-in opens
Mistral's browser flow, and this app never stores credentials.

## Requirements

- The Mistral Vibe CLI installed so that `vibe` and `vibe-acp` are on `PATH`, and signed in
  (run `vibe` once).
- [Bun](https://bun.sh) 1.4+ for the monorepo's install/dev scripts.

## Commands

```bash
bun install        # once (postinstall fixes node-pty perms — never --ignore-scripts)
bun dev            # electron-vite dev: the app with HMR
bun run typecheck  # tsc (main + renderer) and astro check (apps/web)
bun run build      # electron-vite production build + the static marketing page
bun run test       # vitest (apps/desktop)
bun run lint       # eslint + the theme-token check
bun run dist       # electron-builder (macOS targets as vendored; Windows not wired yet)
```

## Layout

```text
apps/desktop        the Electron app — main / preload / renderer (React 19, Tailwind 4)
apps/web            the marketing page (Astro)
docs/               specs, research, ADRs, and the vendored upstream docs
  specs/prism-v1.md the v1 spec: settled decisions, done bar, facts
  adr/              architecture decisions inherited with the vendored shell
  vendor/           upstream vibe-mistro docs, unmodified
```

## Status

`v1` is in progress on `feature/prism-v1`: theme system, context vial and the periodic model
picker land on top of this shell. See [docs/specs/prism-v1.md](docs/specs/prism-v1.md).

## Licence

GPL-3.0 ([LICENSE](LICENSE)). The shell is vendored from
[vibe-mistro](https://github.com/abdullahatrash/vibe-mistro) (MIT); the visual donors are
credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
