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

Third-party npm packages are consumed from their published versions and carry their
own licences in `node_modules/`. Nothing there is modified or redistributed as
source in this repository.
