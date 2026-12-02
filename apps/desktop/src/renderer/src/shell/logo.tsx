import type { JSX } from 'react'

/**
 * The Mistral logomark in liquid glass — the app's brand mark (the user's call:
 * "just use mistral as the logo but have a liquid glass effect").
 *
 * Geometry is the official pixel-brick M, measured off the brand mark (mistral.ai
 * brand assets): a 5.5×5-unit brick wall, each brick 1×1 with half-unit offsets,
 * 26 bricks total — 16 carry the flame ramp (one official colour per row:
 * #FFD800 → #FFAF00 → #FF8205 → #FA500F → #E10500) and 10 are the mark's dark
 * negatives that complete the M's silhouette. The glass treatment is ours:
 * per-brick translucent colour with a white rim, one specular wash across the
 * whole mark (clipped to the bricks), a smoked-glass shadow, and the flame glow
 * behind. Inline SVG so it scales crisply and adds no bundle image.
 *
 * `size` is the mark's HEIGHT in px (width follows the 1.1 : 1 aspect).
 */
export function Logo({ size = 30 }: { size?: number }): JSX.Element {
  return (
    <svg
      aria-hidden
      className="shrink-0"
      width={Math.round(size * 1.1)}
      height={size}
      viewBox="0 0 5.5 5"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        {/* One gradient per flame row: the colour catches light at its top-left
            edge and saturates toward its bottom-right — the glass "fill". */}
        {(
          [
            ['g-row-0', '#FFD800'],
            ['g-row-1', '#FFAF00'],
            ['g-row-2', '#FF8205'],
            ['g-row-3', '#FA500F'],
            ['g-row-4', '#E10500'],
          ] as const
        ).map(([id, color]) => (
          <linearGradient key={id} id={id} x1="0" y1="0" x2="0.55" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
            <stop offset="0.22" stopColor={color} stopOpacity="0.95" />
            <stop offset="1" stopColor={color} />
          </linearGradient>
        ))}
        {/* The specular wash: one light source (upper-left, the Prism key
            light's own 172°) swept across the whole mark, clipped to the bricks
            so it reads as one pane of glass, not 26 stickers. */}
        <linearGradient id="g-sheen" x1="0.1" y1="0" x2="0.75" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="0.4" stopColor="#ffffff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        {/* The flame glow behind the mark, fading out radially. */}
        <radialGradient id="g-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FA500F" stopOpacity="0.32" />
          <stop offset="0.55" stopColor="#FA500F" stopOpacity="0.12" />
          <stop offset="1" stopColor="#FA500F" stopOpacity="0" />
        </radialGradient>
        {/* Every brick, as one clip: the wash above pours only over glass. */}
        <clipPath id="clip-bricks">
          {BRICKS.map(([x, y], i) => (
            <rect key={i} x={x} y={y} width="1" height="1" rx="0.16" />
          ))}
        </clipPath>
      </defs>

      {/* Glow, drawn in a generous pad around the mark. */}
      <rect x="-1.5" y="-1.5" width="8.5" height="8" fill="url(#g-glow)" />

      {/* The glass itself. The group's drop shadow is what floats the pane off
          the canvas; per-brick strokes are the lit rim of each glass cell. */}
      <g filter="drop-shadow(0 0.07px 0.09px rgba(0, 0, 0, 0.38))">
        {BRICKS.map(([x, y, kind], i) =>
          kind === 'smoke' ? (
            <rect
              key={i}
              x={x}
              y={y}
              width="1"
              height="1"
              rx="0.16"
              fill="#0d0c10"
              fillOpacity="0.78"
              stroke="rgba(255, 255, 255, 0.32)"
              strokeWidth="0.045"
            />
          ) : (
            <rect
              key={i}
              x={x}
              y={y}
              width="1"
              height="1"
              rx="0.16"
              fill={`url(#g-row-${y})`}
              stroke="rgba(255, 255, 255, 0.42)"
              strokeWidth="0.045"
            />
          ),
        )}
        {/* The shared specular wash — what makes 26 bricks one pane. */}
        <rect
          x="0"
          y="0"
          width="5.5"
          height="5"
          fill="url(#g-sheen)"
          clipPath="url(#clip-bricks)"
        />
      </g>
    </svg>
  )
}

/**
 * The official brick matrix: [x, y, kind] in mark units. `flame` bricks carry the
 * row colour (the gradient is chosen by row); `smoke` bricks are the mark's dark
 * negatives. Coordinates verified against the brand asset's own rect list.
 */
const BRICKS: ReadonlyArray<readonly [x: number, y: number, kind: 'flame' | 'smoke']> = [
  // Row 0 — the M's top tips.
  [0, 0, 'smoke'],
  [0.5, 0, 'flame'],
  [4, 0, 'smoke'],
  [4.5, 0, 'flame'],
  // Row 1.
  [0, 1, 'smoke'],
  [0.5, 1, 'flame'],
  [1.5, 1, 'flame'],
  [3, 1, 'smoke'],
  [3.5, 1, 'flame'],
  [4.5, 1, 'flame'],
  // Row 2 — the full band through the top.
  [0, 2, 'smoke'],
  [0.5, 2, 'flame'],
  [1.5, 2, 'flame'],
  [2.5, 2, 'flame'],
  [3.5, 2, 'flame'],
  [4.5, 2, 'flame'],
  // Row 3 — the middle vertex hangs below the band.
  [0, 3, 'smoke'],
  [0.5, 3, 'flame'],
  [2, 3, 'smoke'],
  [2.5, 3, 'flame'],
  [4, 3, 'smoke'],
  [4.5, 3, 'flame'],
  // Row 4 — the splayed feet.
  [0, 4, 'smoke'],
  [0.5, 4, 'flame'],
  [4, 4, 'smoke'],
  [4.5, 4, 'flame'],
]
