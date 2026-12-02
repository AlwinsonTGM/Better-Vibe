# `motion/` — the Prism damped-spring motion layer (V3)

Everything that moves in Better-Vibe moves through this module. It is a **utility zone**:
it exports springs, tier-aware easing and a reduced-motion veto, and it owns no surface of
its own. V1 (chrome), V2 (model dropdown), V4 (pixel companions) and V6 (session panes) call
into it; V7 verifies it.

Ported from Obsidian Prism `motion-engine.js` and `src/runtime/reduced-motion-guard.js`
(GPL-3.0-only, © 2026 RMvdesi). The solver numerics are verbatim and pinned by golden
tests; the upstream licence, NOTICE and MODIFICATIONS files are carried unmodified in
`docs/licenses/obsidian-prism/`, each ported file carries its own change notice in its
header, and the registry rows for the four ported files are in
`docs/licenses/obsidian-prism/MODIFICATIONS.md`.

## Why springs

A bezier cannot overshoot, decelerate organically and settle: a spring can. Six underdamped
presets (`ζ < 1`) are solved in closed form and emitted as a CSS `linear()` easing, so a
bounce costs one compositor animation instead of a JS frame loop.

| Preset | k / c / m | Settle | Use for |
|---|---|---|---|
| `bouncy` | 380 / 20 / 1 | 917ms | big surfaces arriving — sheets, panels |
| `micro` | 440 / 24 / 0.85 | 679ms | icons, glyphs, small chips |
| `default` | 380 / 26 / 1 | 779ms | the everyday spring — menus, chips, cards |
| `snappy` | 420 / 30 / 0.9 | 617ms | toolbars, toggles, segmented controls |
| `gentle` | 260 / 26 / 1.05 | 821ms | large geometry — drawers, sidebar widths |
| `indicator` | 430 / 32 / 0.9 | 592ms | indicator slides, underlines, progress dots |

## Tiers

`off | subtle | standard | ultra`, default `standard`, persisted at
`localStorage['better-vibe:prism-motion:v1']`, chosen in **Settings → Motion**. The tier is
written to `document.documentElement.dataset.motion`, which is what the CSS guards key off.

- `off` — nothing animates; final styles are written instantly. CSS collapses every
  transition/animation in the document (`:root[data-motion='off'] *`), JS helpers commit the
  last keyframe and return a zero-length handle.
- `subtle` — 120ms `ease-out`, no overshoot, a multi-frame keyframe list is reduced to its
  first and last frame, stagger caps at 16ms/step and 96ms total.
- `standard` — full springs. The tier the app is designed at.
- `ultra` — same spring path as `standard` (the donor also branches on `subtle` only); a
  surface that wants extra ceremony at `ultra` opts in at its call site.

`prefers-reduced-motion: reduce` outranks every tier: `effectiveMotionTier()` returns `off`
and the CSS `@media` block collapses animation whether or not the app has been told. The
`data-ignore-reduced-motion="1"` root attribute is the explicit opt-out (no UI ships with it).

## Consuming it

### CSS-only (preferred for hover/focus/enter transitions)

`import '../motion'` (once per zone is enough — the tokens ride along), then:

```css
.card       { transition: opacity var(--bv-spring-default-duration) var(--bv-spring-default-ease); }
.indicator  { transition: transform var(--bv-spring-indicator-duration) var(--bv-spring-indicator-ease); }
.drawer     { transition: width var(--bv-spring-gentle-duration) var(--bv-spring-gentle-ease); }
```

Tokens: `--bv-spring-{bouncy,micro,default,snappy,gentle,indicator}-{ease,duration}`,
`--bv-spring-subtle-{ease,duration}`, `--bv-ease-dominant` (`cubic-bezier(0.16, 1, 0.3, 1)`),
`--bv-ease-spring` (`cubic-bezier(0.34, 1.4, 0.64, 1)`) and `--bv-ease-spring-fallback`.
Tier and reduced motion are already handled by the stylesheet — do not re-check them.

### JS spring (dynamic targets, interrupts, canvas)

```ts
import { spring, stagger, getSpringTiming } from '../motion'

const handle = spring(element, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], {
  preset: 'default',
  fill: 'forwards',
  slot: 'panel-enter', // a second animation in this slot cancels the first
})
handle.cancel()
await handle.finished

stagger(panel.querySelectorAll('[data-row]'), [{ opacity: 0 }, { opacity: 1 }], { delayStep: 28 })
```

Tier behaviour is automatic — `spring()` asks the guard and returns a cancelled-looking
zero handle at `off`, `ease-out` at `subtle`, and `linear()`/`cubic-bezier` at
`standard`/`ultra`. Pass `tier` or `reducedMotion` only to force a branch (tests).

### Micro-interactions (press / hover, delegated)

Every control in the app springs on press because of ONE binding, not because of anything
on the control. `main.tsx` arms `bindMicroInteractions(document)` at boot; the listeners
(`pointerdown`, `pointerover`, `focusin`) find their host by walking up from
`event.target`:

```ts
import { bindMicroInteractions } from '../motion'

const binding = bindMicroInteractions(document) // once, at boot
binding.unbind()                                // teardown / HMR
```

Hosts are the donor's set — `button`, `a`, `[role="button"]`, `summary`,
`[data-icon-host]` — and the glyph is the host's marked icon (`[data-anim-icon]` /
`[data-anim-icon-style]`) or its `<svg>`. Physics are the donor's: button press
520/30/0.72 at `scale(0.965)`, icon press 520/28/0.7 at `scale(0.9)` about
`12px 12px` in a `view-box`. Opt out with `data-no-press-spring` on the host or any
ancestor; editable regions and controls containing a text field never press, nor do
surfaces above 420×96.

Micro-interactions are the `standard`/`ultra` feel: at `off` and `subtle` the binding
arms nothing. `prefers-reduced-motion` is the guard's business — a press that does run
still goes through `spring()`, which commits the resting frame instead of animating.

### Staggered groups (the rows of an arriving panel)

A panel that arrives on `.bv-panel-enter` does not need its rows staggered by hand. Mark
the rows and let the group helper do it:

```tsx
import { useGroupEntrance } from '../motion'

const listRef = useGroupEntrance(open) // the surface's own open state
return (
  <div ref={listRef} role="listbox">
    <button data-motion-row>…</button>
  </div>
)
```

`staggerGroup()` / `staggerRowsIn()` are the primitives underneath (`GROUP_SPRING`
360/28, 45ms a row clamped 0–300, `subtle` caps the step at 20ms and the total at 96ms,
`off` collapses every delay). Rows run `fill: 'backwards'`, so a cascading list never
flashes in fully drawn. The panel's arrival is the surface; this is the rows inside it.

### Canvas / WebGL (V4's companions)

```ts
import { springLinear } from '../motion'

const curve = springLinear({ preset: 'bouncy' }) // cached, frozen
const eased = curve.solveAt(elapsedMs / 1000)    // 0 → 1 with overshoot
```

Read the tier with `useEffectiveMotionTier()` and stop the rAF loop at `off`.

### React

```ts
import { useMotionTier, useEffectiveMotionTier } from '../motion'
```

`useMotionTier()` is the stored preference (Settings); `useEffectiveMotionTier()` is what
motion actually does now (re-renders when the OS setting flips).

## Testing

`springs.test.ts` holds values captured by running the **donor file itself** — a mismatch is
a port bug, never a re-baseline. `animate.test.ts` stubs `Element.animate` and asserts the
tier mapping; `motion-tier.test.ts` / `reduced-motion.test.ts` drive the store and the guard
through injected seams (no DOM, `environment: 'node'`). `micro-interactions.test.ts` drives
the binding the same way: a fake document records the three listeners, fake events resolve
hosts, and an injected animator records the physics — with one block running the REAL
`spring()` to prove the tier and the reduced-motion guard do the collapsing.

## Files

| File | Role |
|---|---|
| `springs.ts` | presets + the closed-form solver (`springLinear`) |
| `animate.ts` | easing tokens, `spring()`, `stagger()`, `linear()` support test |
| `micro-interactions.ts` | the delegated press/hover springs (`bindMicroInteractions`) |
| `stagger-group.ts` | row cascades: `staggerGroup`, `staggerRowsIn`, the group constants |
| `motion-tier.ts` | the persisted tier, its store, DOM application |
| `reduced-motion.ts` | the guard (tier `off` / OS setting / explicit opt-out) |
| `use-motion.ts` | React bindings |
| `MotionControl.tsx` | Settings → Motion section |
| `motion-tokens.css` | `--bv-spring-*` tokens, `off` and reduced-motion guards |
| `index.ts` | the public surface (import this, not the files) |
