/**
 * The companion RIG — Obsidian Prism's pixel mascot, rewritten against this app's state (V4).
 *
 * The donor (`_research/obsidian-prism/dual-mascot-rig.js`) drives its pets from a coupled
 * host: a per-model mascot roster, a drag/ballistic/crab-pile physics stage, a 100 ms
 * `setInterval`, DOM measurement and Antigravity's streaming hooks. None of that survives a
 * port, so `pixel-art.ts` keeps the ART (the 16×10 part frames, the palettes, the run-length
 * compositor) and this file keeps only the part of the rig that is about the PET: which
 * frames a given mood shows, on which beat.
 *
 * The three moods are the app's own agent states, not the donor's model camps:
 *
 *   idle       no turn in flight — stand, breathe on the slow beat, blink, sway the tail
 *   busy       a turn is streaming — the donor's `happy` hop, plus the whale's water spout
 *   attention  a permission request is waiting on the user — `wow`'s alert pose + a flashing
 *              attention mark, because the pet is waiting on YOU, not working
 *
 * Everything here is a pure function of `(species, mood, tick)`: no clock, no randomness, no
 * DOM. That is what makes it testable — and it is also what lets the view render a single
 * static frame under `prefers-reduced-motion` instead of running the tick loop at all.
 */

import {
  PALETTES,
  PROPS,
  PX,
  SPECIES_DEF,
  SPECIES_PARTS,
  SYMBOLS,
  drawPixelLayers,
  type FrameDict,
  type PixelFrame,
  type SpeciesId,
} from './pixel-art'

/** The agent states the pet reacts to. Derived from the reducer, never set by the pet. */
export type CompanionMood = 'idle' | 'busy' | 'attention'

/** What the conversation tells the pet. The reducer already carries both flags. */
export interface CompanionSignals {
  /** A turn is in flight (`state.isProcessing`). */
  streaming: boolean
  /** A `session/request_permission` item is still unanswered. */
  awaitingApproval: boolean
}

/**
 * Signals -> mood. An approval prompt outranks streaming: the agent is blocked ON THE USER,
 * which is the state the pet exists to flag, and it stays that way while the turn is open.
 */
export function companionMood({ streaming, awaitingApproval }: CompanionSignals): CompanionMood {
  if (awaitingApproval) return 'attention'
  return streaming ? 'busy' : 'idle'
}

/** Beats per breath (800 ms at `TICK_MS`), the donor's idle `breath` cadence. */
const BREATH_TICKS = 8
/** Beats between blinks. The donor randomises 3–7 s; a fixed 5 s is the same rhythm, testable. */
const BLINK_PERIOD = 50
/**
 * The donor's `BLINK_SINGLE`, one stage per beat: half-lidded, shut, half-lidded — 300 ms of
 * blink, on poses whose eyes the donor allows to blink (`BLINKABLE_POSES`, idle among them).
 */
const BLINK_STAGES = ['half', 'closed', 'half'] as const
type BlinkStage = (typeof BLINK_STAGES)[number]

/**
 * The framed view the strip renders: a tighter crop of the donor's 96×84 design box (its
 * `GRID_OX/GRID_OY` of 8/17 leave the same kind of margin). The margins are the measured
 * extent of the frames these poses use — the dragon's lean reaches one cell left of the body
 * grid, the whale's tail reaches four cells right, props and emotes reach eight cells up and
 * the shadow one cell below. `rig.test.ts` asserts nothing is ever painted outside the frame.
 */
const FRAME_LEFT = 2
const FRAME_RIGHT = 5
const FRAME_TOP = 9
const FRAME_BOTTOM = 1

/** The framed view in CELLS — the pet, its props and its margins. */
export const FRAME_CELLS_W = 16 + FRAME_LEFT + FRAME_RIGHT
export const FRAME_CELLS_H = 10 + FRAME_TOP + FRAME_BOTTOM

/** The strip's canvas size in CSS px, at the grammar's `PX` cell size. */
export const FRAME_WIDTH = FRAME_CELLS_W * PX
export const FRAME_HEIGHT = FRAME_CELLS_H * PX

/** A composed frame: the layers to paint, back to front, and how far the figure is lifted. */
export interface ComposedFrame {
  readonly layers: readonly (PixelFrame | null)[]
  /** Whole-figure lift, in CELLS — a hop. Painters subtract it from the grid origin. */
  readonly lift: number
}

/** The part names a pose addresses. Any name a species lacks resolves to no layer. */
interface PoseSpec {
  shadow: string
  body: string
  eyes: string
  legs?: string
  tail?: string
  ears?: string
  paws?: string
  clawL?: string
  clawR?: string
  prop1?: string
  extraSym?: string
  lift?: number
}

/** The blink stage for a beat, or null when the eyes are open. */
export function blinkStageAt(tick: number): BlinkStage | null {
  const phase = tick % BLINK_PERIOD
  return phase < BLINK_STAGES.length ? (BLINK_STAGES[phase] ?? null) : null
}

/**
 * The pose for one beat. Ported from the donor's `POSE_DSL`/`buildClipLayers` branches for
 * `idle`, `happy` and `wow`, collapsed to the three moods this app has — the whale keeps the
 * donor's `whaleSpout` special case, and the felines keep the donor's slow tail sway.
 */
function poseFor(species: SpeciesId, mood: CompanionMood, tick: number): PoseSpec {
  // The whale has no ears/legs frames at all (the donor leaves those groups empty), so the
  // same pose names are handed to every species and resolve to nothing where they don't exist.
  if (mood === 'busy') {
    const hop = tick % 2 === 1
    return {
      shadow: 'w12',
      body: hop ? 'squash' : 'stand',
      eyes: 'happy',
      legs: hop ? 'crouch' : 'stand',
      ears: hop ? 'nod' : 'stand',
      paws: 'cheer',
      tail: hop ? 'puff' : 'up',
      clawL: hop ? 'up' : 'stub',
      clawR: hop ? 'up' : 'stub',
      // The donor's own whale tell: it spouts while it is pleased.
      prop1: species === 'whale' ? (hop ? 'whaleSpout1' : 'whaleSpout0') : undefined,
      lift: hop ? 1 : 0,
    }
  }

  if (mood === 'attention') {
    // A held alert pose: taller body, wide eyes, up on the front paws, tail up. The mark
    // flashes on a 4-of-8 beat so the corner of an eye catches it without a strobe.
    return {
      shadow: 'w12',
      // `tall` is a clawd-only body (the felines have no such frame); the donor's `wow`
      // keeps a feline upright on its normal body and raises the arms instead.
      body: species === 'clawd' ? 'tall' : 'stand',
      eyes: 'wide',
      legs: 'stand',
      ears: 'stand',
      paws: 'up',
      tail: 'puff',
      clawL: 'up',
      clawR: 'up',
      extraSym: tick % 8 < 4 ? 'bang' : undefined,
    }
  }

  const breathe = tick % BREATH_TICKS === 0
  return {
    shadow: breathe ? 'w14' : 'w12',
    // The whale squashes instead of crouching: it has no legs, so the donor folds the
    // breath into the body and cancels the sink.
    body: breathe && species === 'whale' ? 'squash' : 'stand',
    eyes: blinkStageAt(tick) ?? 'open',
    legs: breathe ? 'crouch' : 'stand',
    // The donor's `SLOW_TAIL_POSES` sway: three beats per tail frame, not one.
    tail: Math.floor(tick / 3) % 2 === 1 ? 'sway' : 'up',
    ears: 'stand',
    paws: 'none',
    clawL: 'stub',
    clawR: 'stub',
  }
}

/** A named frame, or null when the species has no such part/frame. */
function pickFrame(dict: FrameDict | undefined, name: string | undefined): PixelFrame | null {
  return name && dict ? (dict[name] ?? null) : null
}

/**
 * Compose the layers for one beat, back to front in the donor's own paint order (shadow and
 * tail behind the body, ears and eyes over it, arms/claws in front, props and emotes on top).
 */
export function companionFrame(
  species: SpeciesId,
  mood: CompanionMood,
  tick: number,
): ComposedFrame {
  const parts = SPECIES_PARTS[species]
  const pose = poseFor(species, mood, tick)
  return {
    layers: [
      pickFrame(parts.shadow, pose.shadow),
      pickFrame(parts.tail, pose.tail),
      pickFrame(parts.legs, pose.legs),
      pickFrame(parts.body, pose.body),
      pickFrame(parts.mouth, undefined),
      pickFrame(parts.ears, pose.ears),
      pickFrame(parts.eyes, pose.eyes),
      pickFrame(parts.paws, pose.paws),
      pickFrame(parts.clawL, pose.clawL),
      pickFrame(parts.clawR, pose.clawR),
      pickFrame(PROPS, pose.prop1),
      pickFrame(SYMBOLS, pose.extraSym),
    ],
    lift: pose.lift ?? 0,
  }
}

/** One frame to paint: which pet, in which mood, on which beat. */
export interface CompanionRender {
  species: SpeciesId
  mood: CompanionMood
  /** Beat index. Callers step it by one per `TICK_MS`; a static pose just keeps it fixed. */
  tick: number
  /**
   * CSS px per cell, defaulting to the grammar's `PX`. Only the settings thumbnails pass
   * anything else: they are the same art at a smaller whole-pixel cell size, never a
   * downscaled raster.
   */
  pxSize?: number
}

/**
 * Paint one frame of the strip. The caller owns the canvas and its device-pixel-ratio
 * transform; this clears the CSS-px box it is given and draws into it at `PX` per cell.
 *
 * The body grid lands at (`FRAME_LEFT`, `FRAME_TOP`) inside the frame — the lift a hop adds
 * moves it up by whole cells, so the pixels stay on exact device pixels at any whole-pixel
 * cell size.
 */
export function renderCompanion(
  ctx: CanvasRenderingContext2D,
  { species, mood, tick, pxSize = PX }: CompanionRender,
): void {
  const { layers, lift } = companionFrame(species, mood, tick)
  ctx.clearRect(0, 0, FRAME_CELLS_W * pxSize, FRAME_CELLS_H * pxSize)
  ctx.imageSmoothingEnabled = false
  drawPixelLayers(ctx, FRAME_LEFT, FRAME_TOP - lift, pxSize, PALETTES[species], layers)
}

/** The first beat a species starts on, so pets do not idle in lockstep with each other. */
export function phaseFor(species: SpeciesId): number {
  return SPECIES_DEF[species].basePhase
}
