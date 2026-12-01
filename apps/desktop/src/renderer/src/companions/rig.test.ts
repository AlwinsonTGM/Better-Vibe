import { describe, expect, it } from 'vitest'
import {
  PALETTES,
  PROPS,
  PX,
  SPECIES_ORDER,
  SPECIES_PARTS,
  SYMBOLS,
  type SpeciesId,
} from './pixel-art'
import {
  FRAME_CELLS_H,
  FRAME_CELLS_W,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  blinkStageAt,
  companionFrame,
  companionMood,
  phaseFor,
  renderCompanion,
  type CompanionMood,
} from './rig'

/**
 * The companion rig: signals -> mood -> the frames one beat shows. These are the properties
 * the acceptance criteria name — the pet reacts to streaming/approval/idle, every species
 * draws, and nothing is painted outside the strip's canvas — plus the ones that keep the
 * port honest against the donor's grammar (100 ms beats, PX-sized cells, the whale's spout).
 */

const MOODS: CompanionMood[] = ['idle', 'busy', 'attention']
/**
 * Beats worth covering: every pose only depends on the tick MODULO its cycle (2 for the hop,
 * 4 for the tail, 8 for the breath, 50 for the blink), so 0–11 plus one blink window covers
 * the whole space — and keeps the bounds sweep fast enough to run inside a unit test.
 */
const TICKS = [...Array.from({ length: 12 }, (_, i) => i), 50, 51, 52]

describe('companionMood', () => {
  it('maps the reducer signals to the three poses', () => {
    expect(companionMood({ streaming: false, awaitingApproval: false })).toBe('idle')
    expect(companionMood({ streaming: true, awaitingApproval: false })).toBe('busy')
    expect(companionMood({ streaming: false, awaitingApproval: true })).toBe('attention')
  })

  it('lets a pending approval outrank a streaming turn — the agent is blocked on the user', () => {
    expect(companionMood({ streaming: true, awaitingApproval: true })).toBe('attention')
  })
})

describe('companionFrame', () => {
  /** The frame names a composed layer stack resolved, per species part group. */
  function names(species: SpeciesId, mood: CompanionMood, tick: number): (string | null)[] {
    return companionFrame(species, mood, tick).layers.map((layer) => {
      if (!layer) return null
      const groups = SPECIES_PARTS[species]
      for (const [group, dict] of Object.entries(groups)) {
        for (const [name, frame] of Object.entries(dict)) {
          if (frame === layer) return `${group}.${name}`
        }
      }
      return 'other'
    })
  }

  it('idles on open eyes and blinks on the donor cadence', () => {
    // `BLINK_SINGLE`: half, shut, half — one stage per 100 ms beat, then 4.7 s of open eyes.
    expect(blinkStageAt(0)).toBe('half')
    expect(blinkStageAt(1)).toBe('closed')
    expect(blinkStageAt(2)).toBe('half')
    expect(blinkStageAt(3)).toBeNull()
    expect(blinkStageAt(49)).toBeNull()
    expect(blinkStageAt(50)).toBe('half')
    expect(names('whale', 'idle', 5)).toContain('eyes.open')
    expect(names('cat', 'idle', 0)).toContain('eyes.half')
  })

  it('hops between a stand and a squash while a turn streams', () => {
    const up = companionFrame('whale', 'busy', 0)
    const hop = companionFrame('whale', 'busy', 1)
    expect(up.lift).toBe(0)
    expect(hop.lift).toBe(1)
    expect(names('whale', 'busy', 0)).toContain('eyes.happy')
    expect(names('whale', 'busy', 0)).toContain('body.stand')
    expect(names('whale', 'busy', 1)).toContain('body.squash')
    expect(names('whale', 'busy', 0)).toContain('paws.cheer')
  })

  it('spouts water only for the whale, which is the donor’s own tell', () => {
    expect(companionFrame('whale', 'busy', 0).layers).toContain(PROPS.whaleSpout0)
    expect(companionFrame('whale', 'busy', 1).layers).toContain(PROPS.whaleSpout1)
    for (const species of ['cat', 'dragon', 'clawd'] as const) {
      const { layers } = companionFrame(species, 'busy', 0)
      expect(layers).not.toContain(PROPS.whaleSpout0)
      expect(layers).not.toContain(PROPS.whaleSpout1)
    }
  })

  it('holds a wide-eyed alert pose with a flashing mark while a permission waits', () => {
    expect(names('cat', 'attention', 0)).toContain('eyes.wide')
    expect(names('cat', 'attention', 0)).toContain('paws.up')
    expect(names('cat', 'attention', 0)).toContain('body.stand')
    expect(names('clawd', 'attention', 0)).toContain('body.tall')
    expect(names('clawd', 'attention', 0)).toContain('clawR.up')
    // The mark is on for the first half of every eight beats, off for the second.
    expect(companionFrame('whale', 'attention', 0).layers).toContain(SYMBOLS.bang)
    expect(companionFrame('whale', 'attention', 4).layers).not.toContain(SYMBOLS.bang)
  })

  it('renders every species in every mood without a missing frame', () => {
    for (const species of SPECIES_ORDER) {
      for (const mood of MOODS) {
        for (const tick of TICKS) {
          // An empty frame is legitimate: the donor's `CAT_PARTS.paws.none` is the
          // "no paws to draw" placeholder, which its own compositor skips by design.
          const painted = companionFrame(species, mood, tick).layers.filter(
            (layer) => layer !== null && layer.rows.length > 0,
          )
          // Body + shadow at minimum; the whale has no legs/ears, the clawd no tail.
          expect(painted.length).toBeGreaterThanOrEqual(3)
        }
      }
    }
  })

  it('is a pure function of species, mood and tick', () => {
    expect(companionFrame('dragon', 'idle', 17)).toEqual(companionFrame('dragon', 'idle', 17))
    expect(companionFrame('dragon', 'idle', 17)).not.toEqual(companionFrame('dragon', 'idle', 18))
  })

  it('gives each species its own starting beat, so pets do not idle in lockstep', () => {
    expect(phaseFor('whale')).toBe(31)
    expect(phaseFor('clawd')).toBe(0)
    expect(new Set(SPECIES_ORDER.map(phaseFor)).size).toBe(SPECIES_ORDER.length)
  })
})

/** A canvas 2D context stand-in that records what the rig paints (no DOM in the unit tests). */
function fakeContext(): {
  ctx: CanvasRenderingContext2D
  fills: { style: string; x: number; y: number; w: number; h: number }[]
  cleared: { w: number; h: number } | null
} {
  const fills: { style: string; x: number; y: number; w: number; h: number }[] = []
  let cleared: { w: number; h: number } | null = null
  const ctx = {
    fillStyle: '',
    imageSmoothingEnabled: true,
    clearRect: (_x: number, _y: number, w: number, h: number) => {
      cleared = { w, h }
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      fills.push({ style: String(ctx.fillStyle), x, y, w, h })
    },
  } as unknown as CanvasRenderingContext2D
  return {
    ctx,
    fills,
    get cleared() {
      return cleared
    },
  }
}

describe('renderCompanion', () => {
  const CASES = SPECIES_ORDER.flatMap((species) =>
    MOODS.flatMap((mood) => TICKS.map((tick) => ({ species, mood, tick }))),
  )

  it('clears the strip box and paints inside it — for every species, mood and beat', () => {
    for (const { species, mood, tick } of CASES) {
      const fake = fakeContext()
      renderCompanion(fake.ctx, { species, mood, tick })
      expect(fake.cleared).toEqual({ w: FRAME_WIDTH, h: FRAME_HEIGHT })
      expect(fake.fills.length).toBeGreaterThan(10)
      for (const fill of fake.fills) {
        // Whole cells, inside the canvas: a fractional or negative rect is a clipped pet.
        expect(fill.w).toBeGreaterThan(0)
        expect(fill.w % PX).toBe(0)
        expect(fill.h % PX).toBe(0)
        expect(fill.x).toBeGreaterThanOrEqual(0)
        expect(fill.y).toBeGreaterThanOrEqual(0)
        expect(fill.x + fill.w).toBeLessThanOrEqual(FRAME_WIDTH)
        expect(fill.y + fill.h).toBeLessThanOrEqual(FRAME_HEIGHT)
      }
    }
  })

  it('only paints colours the species palette defines', () => {
    for (const species of SPECIES_ORDER) {
      const fake = fakeContext()
      renderCompanion(fake.ctx, { species, mood: 'idle', tick: 3 })
      const palette = new Set(Object.values(PALETTES[species]))
      for (const fill of fake.fills) {
        expect(palette.has(fill.style)).toBe(true)
      }
    }
  })

  it('merges horizontal runs into single fills rather than one per cell', () => {
    const fake = fakeContext()
    renderCompanion(fake.ctx, { species: 'whale', mood: 'idle', tick: 5 })
    const widest = Math.max(...fake.fills.map((fill) => fill.w))
    // The whale's body is 12 cells across; at least one run must span several cells.
    expect(widest).toBeGreaterThanOrEqual(PX * 4)
    // And the whole pet must cost far fewer fills than its cells.
    expect(fake.fills.length).toBeLessThan(FRAME_CELLS_W * FRAME_CELLS_H)
  })
})
