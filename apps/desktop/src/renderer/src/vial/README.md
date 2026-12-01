# Context vial (T2)

The shallow-water tube mounted above the composer. Obsidian Prism's simulation, rendered in
Better-Vibe and driven by live ACP telemetry.

```
apps/desktop/src/renderer/src/vial/
├── vial-core.js        vendored donor (GPL-3.0-only, see NOTICE.md) — water, glass, shader
├── vial-core.d.ts      its typed seam
├── vial-state.ts       ACP usage -> { fill, tokens, contextWindow, streaming }; agitation
├── Vial.tsx            the host: canvas, rAF loop, reduced motion, 2d switch, readout
└── NOTICE.md           donor NOTICE + the modification notice
```

## Seam

The core is a renderer, not a component. It owns no loop and reads no DOM:

```ts
const vial = mountPhysicalWaterVial(canvas, {
  renderer: 'webgl2' | '2d',      // '2d' forces the canvas2d fallback
  reduceMotion: boolean,          // static, snapped fill (prefers-reduced-motion)
  showScaleLabels: boolean,       // the etched ruler's 9px numerals
  getState: () => ({ isDark, accentTone, fill, maxTokens, streaming, critical }),
})
vial.step(dtSec)                  // until vial.isSettled()
vial.agitate(impulse)             // prompt sent / stream start / stream end
vial.setTheme(isDark); vial.dispose()
```

`Vial.tsx` is the only consumer; mount it with
`<Vial usage={state.usage} streaming={state.isProcessing} fallbackContextWindow={…} />`
(`conversation/Conversation.tsx`, directly above `<Composer>`, inside a `.conv-measure` block).
`fallbackContextWindow` is the active model's `max_context_length`, read from the shared
model catalogue (`../model-picker/catalog-store` + `contextWindowFor`) — the same lookup the
picker captions its tiles with, so the tube and the tiles cannot tell different stories.

## The number the water level means

`fill = usage.used / usage.size` — ACP `usage_update.size` is the EFFECTIVE session window and
wins. `~/.vibe/config.toml`'s per-model `max_context_length` is the provider's raw ceiling and is
only a fallback (`fallbackContextWindow` prop) for a session that has not reported a size. No
512,000 is hardcoded: an unknown window leaves the tube empty and the label honest.

## Verifying the parts that are easy to fake

- `bun run test` — `vial-state.test.ts` (derivation, agitation) and `vial-core.test.ts` (mounts
  and paints on a stub canvas with `document`/`window` absent, forced 2d, reduceMotion snap,
  ruler labels following the host window).
- Canvas2d fallback in the real app: `localStorage['better-vibe:vial-renderer'] = '2d'`, reload.
  The wrapper exposes `data-vial-renderer` and `data-vial-fill` for assertions.
