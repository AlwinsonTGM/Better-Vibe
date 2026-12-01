# Third-party notices

Better-Vibe is distributed under **GPL-3.0** (see [`LICENSE`](./LICENSE)). It is a
derivative work of the projects below; their notices are preserved here in full as
their licences require.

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
Copyright (C) 2026 RMvdesi, `v1.0.9-beta.2` (contains `GPL-3.0-only`).
Its theme tokens, shallow-water vial, motion engine and 2D periodic model picker
are reused directly.

**Obligations that follow from its `NOTICE` and must be honoured before any of its
code ships in a build (T1 onwards):**

- The whole distributed work stays GPL-3.0 with corresponding source available.
- Retain its copyright notices, and carry its `NOTICE` + `THIRD_PARTY_NOTICES.md`
  verbatim (see `_research/obsidian-prism/`) alongside this file once its files are
  vendored.
- Mark modified files prominently, with the date of modification.
- Visible credit to **Obsidian Prism / RMvdesi**
  (<https://github.com/RMvdesi/obsidian-prism>), including in any About/settings UI.
- Do not use the names "Obsidian Prism" or "RMvdesi" to endorse or promote this
  product, and do not present it as an official Obsidian Prism release.

obsidian-prism in turn absorbs MIT-licensed components (0DNANCY/agy-claude-style,
ATtacK030130/antigrative-dashboard, LLYSH-HANNARI/effort-slider, yiheng8023/
antigravity-chinese); their notices travel with the sections of its code we reuse.

## 3. Runtime dependencies

Third-party npm packages are consumed from their published versions and carry their
own licences in `node_modules/`. Nothing there is modified or redistributed as
source in this repository.
