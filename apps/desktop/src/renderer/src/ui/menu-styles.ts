/**
 * Shared class strings for the base-ui popup family (Menu / ContextMenu / Popover /
 * Select), factored out so the surface + highlight-row look lives in ONE place instead of
 * being re-typed per primitive. Compose with `cn()`, layering each primitive's own layout
 * (sizing, padding, z-index, overflow) and any genuine per-component difference (e.g.
 * context-menu's `data-[disabled]` handling) around these.
 */

/**
 * The floating-popup SURFACE tokens common to every popup: glisse's Liquid Glass
 * material, worn as a plain class so it works on ANY host element (`_research/glisse/src/
 * styles.css`, `.lg-glass`). The tint, frost and edge all read the `--lg-*` bridge in
 * `theme/liquid-glass.css` — nothing is coloured here.
 *
 * `.lg-glass` alone is self-sufficient, and that is why this string can be the shared
 * seam. On any element it paints:
 *   - the glass tint — `background-color: var(--lg-glass)` (the bridge's smoked/milk
 *     glass per quadrant), which is also what `prefers-reduced-transparency` and
 *     `prefers-contrast: more` swap for an opaque `Canvas`;
 *   - the frost — `backdrop-filter: blur(var(--lg-blur))` (the bridge's 20px, i.e.
 *     Prism's smoked-glass blur) `brightness()` `saturate()`;
 *   - the edge — an inset 0.5px `--lg-edge` hairline — and the `--lg-drop` shadow.
 *
 * What the class does NOT bring is what glisse's `useRefraction` hook writes onto the
 * element at runtime: the painted lit rim (`--lg-rim` + `data-rim`, which replaces that
 * inset hairline with a rim image sized to the element's real radius), the bend of the
 * live page behind it (Chromium samples and displaces it), the rim's dispersion and the
 * `prefers-reduced-motion`-aware re-fitting. The hook lives inside glisse's `<Glass>`
 * component and cannot be called from a class string, so the primitives that own their
 * popup element render `render={<Glass variant="regular" />}` on top of this string —
 * `Glass` applies `lg-glass` itself, so those popups carry the class twice (inert) —
 * and Select, whose popup another surface owns, keeps the class-only material. A class
 * string also cannot carry `data-variant`, so `<Glass>` supplies the `regular` frost;
 * the bridge's `--lg-blur` already exceeds it.
 *
 * The old `border border-border bg-card shadow-md` tokens are gone on purpose: glisse's
 * stylesheet is unlayered, so its `background-color`, `box-shadow` and `backdrop-filter`
 * already outrank Tailwind's layered utilities — those three would be dead CSS — and a
 * 1px `--border` line next to the 0.5px glass edge read as a doubled rim.
 */
export const menuSurfaceClass =
  'lg-glass rounded-md text-sm text-foreground outline-none shadow-[0_12px_40px_var(--lg-shadow)]'

/**
 * The highlight-row ITEM tokens shared by MenuItem / MenuRadioItem / ContextMenuItem:
 * a padded flex row with the base-ui `data-[highlighted]` accent wash — a QUIET
 * wash (the vision pass: the old full `bg-primary` fill next to a selection
 * checkmark read as a doubled indicator; Apple's menus carry selection in the
 * marker, hover in a tint). The `data-[disabled]` styling is NOT here — only
 * context-menu carries it, so it stays local there.
 */
export const menuItemClass =
  'flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 outline-none data-[highlighted]:bg-primary/15 data-[highlighted]:text-foreground'
