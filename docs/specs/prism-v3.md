# Prism v3 — motion choreography + carried polish

Spec for the v3 wave. Everything here builds on `feature/prism-v2` (v2 shipped, epic #7
closed; the residue was closed by commits `bed669e`…`b38e2fe` + `0dd8428`). Read
`docs/specs/prism-v1.md` first (the visual contract), and for motion read
`_research/_prism-audit.md` §7 plus the donor engine itself
(`_research/obsidian-prism/motion-engine.js` — read-only, never modify `_research/`).

## The gap v3 closes

The v2 motion layer ported the donor's ENGINE faithfully — solver, six presets, tiers,
golden tests against the donor's own output — but applied it to a narrow surface
(arrivals, chrome, the vial canvas). The donor binds springs to EVERY interactive
element (`bindMicroInteractions` over `button, a, [role="button"], summary,
[data-icon-host]`: button press 520/30/0.72, icon press 520/28/0.7 view-box origin
12px 12px), staggers group entrances (360/28, `staggerMs` 45, subtle caps the step at
20ms), and glides indicators. Our `spring()`/`stagger()` in `motion/animate.ts` are
ported and golden-tested with ZERO consumers. v3 wires the feel.

## Tickets

| id | ticket | blocked-by |
|---|---|---|
| M1 | Micro-interaction springs — delegated press/hover choreography on host elements, the donor's `bindMicroInteractions` ported onto our `spring()` | — |
| M2 | Staggered group entrances + an indicator glide on a real surface | M1 |
| P1 | Context-window vocabulary — ONE ruling shared by the dropdown rows and the vial | — |
| P2 | Vial GL-context-loss retry — an explicit affordance that re-runs classification | P1 |
| P3 | Branch-chip staleness — subscribe the chrome bar chip to the git-status stream | M1 |
| P4 | Split-view affordances — alt/middle-click a tab into the other column; draggable divider | M1 |
| P5 | Protocol-doc thinking-value drift | done (`0dd8428`) |
| I1 | Integration: gates + e2e + screenshots + GLM vision pass + epic close | all |

## The ruling P1 implements (from `motion/catalog-merge.ts`'s header, v2's #8 label ruling)

One number per model, everywhere: the session's reported window when it has reported
one, capped by the model's own maximum when that is SMALLER (and then it says so);
with no session report yet, the model's configured maximum. The dropdown rows already
follow it — `buildPickerModels`/`describeContextWindow`. The vial must read from the
same ruling (today it can print a different denominator for the same model). Export
one resolver, consume everywhere; no surface keeps a private vocabulary.

## Mandates (unchanged from v2)

- **DeepSeek 4.1 Flash 1017 (Mistral hosted)** implements every ticket.
- **GLM 5.3 Flash (Mistral hosted)** looks at every image — screenshots, baselines,
  vision passes. **DeepSeek never looks at an image.**
- Checkpoint commits per slice, `V3: <lowercase summary>` + the Mistral Vibe trailer.
  Never push. No `@ts-ignore` / `@ts-expect-error` / `eslint-disable` / `as any`.
- Attribution: anything derived from the donor (GPL-3.0) gets a row in
  `docs/licenses/obsidian-prism/MODIFICATIONS.md`.
- Gates per ticket: `bun run typecheck`, `bun run lint`, the ticket's tests
  (`bunx vitest run <paths>`), and for integration `bun run build` + `bun run test:e2e`
  (build first). Baselines: recapture ONLY when the diff is the new motion AND the new
  frame is the honest settled state — say so in the commit.

## Motion facts the workers need (donor, verified in the audit)

- Presses run stiffer than layout: button 520/30/0.72, icon 520/28/0.7
  (`transformBox: 'view-box'`, origin 12px 12px), vs layout springs 260–440.
- Stagger: `stiffness 360, damping 28`, `staggerMs 45` (0–300 clamp), `subtle` caps the
  step at 20ms and collapses keyframes to first+last.
- Tiers: `off` commits final styles; `subtle` is the cheaper algorithm (120ms ease-out,
  no solve); `standard` springs; `ultra` adds opted-in ceremony. Reduced motion outranks
  the tier everywhere — including every new choreography added here.
