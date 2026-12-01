import type { JSX } from 'react'

/** The caption `Vial.tsx` shows beside the frame. */
export const VIAL_UNAVAILABLE_CAPTION = 'vial unavailable'
/** Its tooltip: what happened, in one sentence, without asking the user to fix anything. */
export const VIAL_UNAVAILABLE_HINT =
  'This machine gave the vial no drawing surface (no WebGL2 and no canvas2d), so the water level cannot be drawn. Context usage is still tracked and still shown here.'

/**
 * The vial's failure state (B1): an empty, etched-glass tube where the live canvas would be.
 *
 * When the core cannot obtain a drawing surface there is nothing to animate, so this is
 * deliberately static — a `.bv-glass` shell with a `.bv-etched` bore, a dry floor line and a
 * single pendant droplet. It occupies exactly the box the canvas would (`width` x `height`),
 * so the composer above/below it does not shift when a machine falls back to it, and it is
 * painted in theme tokens rather than left as an unpainted canvas (the v2 white box).
 *
 * The caption lives beside the frame in `Vial.tsx`'s label row, not inside it: at the 60 px
 * default width the tube is too narrow for legible text, and the label row is already the
 * place the rest of the reading is spelled out.
 */
export function VialUnavailable({
  width,
  height,
  reason = 'no-context',
}: {
  /** Display width in CSS px — the same value the canvas would have been given. */
  width: number
  /** Display height in CSS px — the same value the canvas would have been given. */
  height: number
  /** Why there is no surface; `mount-failed` means the core threw instead of degrading. */
  reason?: 'no-context' | 'mount-failed'
}): JSX.Element {
  return (
    <div
      className="bv-glass relative shrink-0 overflow-hidden"
      style={{ width, height }}
      data-vial-frame="unavailable"
      data-vial-failure={reason}
      role="img"
      aria-label="Context vial unavailable on this machine — no drawing surface"
      title="The vial could not get a drawing surface on this machine, so it shows no water level."
    >
      {/* The bore: etched, dry, and inset the way the donor's glass wall insets its chamber.
          The inset ring is what keeps it legible on a dark theme, where both the glass tint
          and the sunken well sit within a few percent of the canvas. */}
      <div className="bv-etched absolute inset-x-[20%] top-[7%] bottom-[9%] overflow-hidden rounded-full ring-1 ring-inset ring-foreground/10">
        {/* Floor hairline — the tube is empty, so this is the only edge that catches light. */}
        <div className="absolute inset-x-[12%] bottom-[3%] h-px bg-foreground/35" />
        {/* One held droplet, the smallest sign the vial is present but not filling. */}
        <div className="absolute bottom-[7%] left-1/2 h-[3px] w-[3px] -translate-x-1/2 rounded-full bg-foreground/40" />
      </div>
      {/* The lip: a single specular line so the frame reads as glass, not as a hole. */}
      <div className="absolute inset-x-[16%] top-[5%] h-px bg-foreground/25" aria-hidden />
    </div>
  )
}
