# Third-party notices

Better-Vibe is distributed under **GPL-3.0** (see [`LICENSE`](./LICENSE)). It is a
derivative work of the projects below; their notices are preserved here and, where a
project ships its own notice files, verbatim under [`docs/licenses/`](./docs/licenses/)
as its licence requires.

## 1. vibe-mistro — MIT

The Electron shell (Bun-workspaces monorepo: `apps/desktop`, `apps/web`, and the
architecture docs under `docs/`) is vendored from
[vibe-mistro](https://github.com/abdullahatrash/vibe-mistro) @ `08bd4b6`, and
renamed to Better-Vibe. Files under `apps/` and `docs/adr/` originate there and
have been modified (product rename, ACP version drift fixes, feature work).

Upstream root docs (AGENTS.md / CLAUDE.md / CONTEXT.md / HANDOFF.md / README.md /
LICENSE) are preserved unmodified in `docs/vendor/vibe-mistro/`.

```
MIT License

Copyright (c) 2026 Abdullah Atrash

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

MIT is compatible with the GPL-3.0 that governs this combined work.

## 2. obsidian-prism — GPL-3.0-only, with NOTICE §7 terms

Visual donor: [obsidian-prism](https://github.com/RMvdesi/obsidian-prism),
Copyright (C) 2026 RMvdesi, `v1.0.9-beta.2` @ `bf64fdc` (contains `GPL-3.0-only`).
Its theme tokens, shallow-water vial, damped-spring motion engine and pixel-mascot art
are reused directly. (Its 2D periodic model picker was reused in v1 and **retired in
v2** — see `MODIFICATIONS.md`.)

**Its code ships here as of T1**, so its own legal files are carried verbatim in
[`docs/licenses/obsidian-prism/`](./docs/licenses/obsidian-prism/):

- [`NOTICE`](./docs/licenses/obsidian-prism/NOTICE) — the §7 attribution, copyleft and
  non-endorsement conditions;
- [`THIRD_PARTY_NOTICES.md`](./docs/licenses/obsidian-prism/THIRD_PARTY_NOTICES.md) —
  the MIT notices obsidian-prism itself absorbs;
- [`LICENSE`](./docs/licenses/obsidian-prism/LICENSE) — its GPL-3.0 text;
- [`MODIFICATIONS.md`](./docs/licenses/obsidian-prism/MODIFICATIONS.md) — which of our
  files derive from which upstream file, what changed, and the date (2026-12-01).

Obligations honoured by this repository:

- The whole distributed work is GPL-3.0; complete source is this repository.
- Its copyright notices, `NOTICE` and `THIRD_PARTY_NOTICES.md` are retained verbatim
  (see the directory above).
- The vendored vial core and the lifted mascot art each carry their own copy of the
  donor `NOTICE` + this project's modification notice, so the terms cannot be separated
  from the code:
  [`vial/NOTICE.md`](./apps/desktop/src/renderer/src/vial/NOTICE.md) and
  [`companions/NOTICE.md`](./apps/desktop/src/renderer/src/companions/NOTICE.md).
- Modified files are marked in place with the modification date, and the full list is
  in `docs/licenses/obsidian-prism/MODIFICATIONS.md` (theme system, vial, motion layer,
  pixel companions; the v1 periodic model picker is listed there as a retired port).
- Visible credit to **Obsidian Prism / RMvdesi**
  (<https://github.com/RMvdesi/obsidian-prism>) is shown in the app under
  **Settings → Appearance** (*"Palettes adapted from Obsidian Prism by RMvdesi
  (GPL-3.0-only; modified)."*), **Settings → Pixel companion** (*"Pixel mascot art
  adapted from …"*) and **Settings → Motion** (*"Springs adapted from …"*).
- The names "Obsidian Prism" and "RMvdesi" are used only as attribution: Better-Vibe is
  not an official Obsidian Prism release and is not endorsed by its author.

obsidian-prism in turn absorbs MIT-licensed components (0DNANCY/agy-claude-style,
ATtacK030130/antigrative-dashboard, LLYSH-HANNARI/effort-slider, yiheng8023/
antigravity-chinese); their notices travel with its `THIRD_PARTY_NOTICES.md` above.

## 3. Runtime dependencies

`apps/desktop`'s production dependencies are what electron-builder packs into the
artifact as `node_modules`. Versions and licences below were read from each installed
package's own `license` field and cross-checked against `bun.lock` (verified
2026-12-02):

| Package | Version | Licence |
|---|---|---|
| `@lexical/react` | 0.46.0 | MIT |
| `lexical` | 0.46.0 | MIT |
| `chokidar` | 5.0.0 | MIT |
| `electron-updater` | 6.8.11 | MIT |
| `glisse` | 1.0.2 | MIT |
| `@lydell/node-pty` and its six `@lydell/node-pty-<platform>-<arch>` prebuilds | 1.2.0-beta.12 | MIT |

All permissive and GPL-3.0-compatible; nothing here is modified, and each package
ships its own licence file in `node_modules/`. The packaged `app.asar` carries their
whole closure — 51 packages at 1.0.0, MIT throughout except `semver` (ISC),
`graceful-fs` and `sax` (BlueOak-1.0.0) and `argparse` (Python-2.0); every one of them
permits redistribution under the GPL.

### 3.1 Bundled into the renderer

The renderer's libraries are `devDependencies` because vite compiles them into
`out/renderer`: no `node_modules` copy travels with the artifact (the packaged asar
holds `out/` plus the 51 packages above, and no `react`, `shiki`, `@xterm`, `@base-ui`
or `@fontsource-variable` folder), but their compiled code does. All 44 direct
dependencies of `apps/desktop` are permissive — MIT, ISC, Apache-2.0 (`streamdown`,
`@streamdown/code`, `@pierre/diffs`, `@pierre/trees`) and one OFL-1.1 typeface pair —
and each published package carries its own licence text.

The typeface is the one that needs the file itself: **Geist and Geist Mono**
(`@fontsource-variable/geist`, `@fontsource-variable/geist-mono`, 5.3.0) are
**OFL-1.1**, © 2024 The Geist Project Authors
(<https://github.com/vercel/geist-font>), and the OFL requires the copyright notice and
the licence text to travel *with* the fonts. They do: `electron-builder.yml` copies both
packages' own `LICENSE` into the bundle as `resources/licenses/geist-OFL-1.1.txt` and
`resources/licenses/geist-mono-OFL-1.1.txt`, verbatim from the installed package — so a
font upgrade can never leave a stale licence behind.

### 3.2 What a packaged app carries

Every artifact ships its own licences (`electron-builder.yml` → `extraResources`), which
is what GPL-3.0 practice asks of a distributed binary and what the Obsidian Prism
`NOTICE` §7 terms assume the reader can reach. Verified on a packaged Windows build
(`electron-builder --win --x64 --dir`, 2026-12-02):

- `resources/LICENSE` — this project's GPL-3.0 text;
- `resources/THIRD_PARTY_NOTICES.md` — this file;
- `resources/licenses/geist-OFL-1.1.txt`, `resources/licenses/geist-mono-OFL-1.1.txt`;
- `LICENSE.electron.txt` and `LICENSES.chromium.html` at the bundle root, which
  electron-builder copies for Electron and Chromium themselves.

The complete corresponding source for the GPL-3.0 work is this repository; Settings →
About links to it, alongside the version the running bundle reports.
