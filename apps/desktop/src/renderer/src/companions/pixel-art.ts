/**
 * Pixel-mascot ART — the procedural pixel grammar and species frames of Obsidian
 * Prism's `dual-mascot-rig.js`, lifted verbatim (V4, prism-v2).
 *
 * These are NOT sprite atlases: the donor draws every pet as a composition of 16×10
 * cell frames through `drawPixelLayers` (below), so the art lives as data and the rig
 * lives in `rig.ts`. Provenance: `_research/obsidian-prism/dual-mascot-rig.js`
 * (read-only donor; GPL-3.0-only, adapted — see NOTICE.md in this folder).
 *
 * The grammar, from the donor header and unchanged here:
 * - `PX = 3` CSS px per cell, discrete `TICK_MS = 100` ms beats.
 * - Zero black outline, zero eye-specular noise, pure square geometry.
 * - Shade char `'s'` (the darker pass of the body colour); 1×2 vertical pupil `'o'`.
 * - Species base phases come from the donor's `SPECIES_DEF`, so a pet's idle starts at
 *   its own point in the cycle instead of in lockstep with every other species.
 *
 * Frame shape: `{ ox, oy, rows }` — `rows` is the cell glyph grid, `ox`/`oy` its cell
 * offset inside the 16×10 body grid. `. ` and ` ` are transparent; every other glyph
 * indexes the species palette in `PALETTES`.
 */

/** CSS px per pixel cell (donor `PX`). */
export const PX = 3
/** Discrete animation beat, in milliseconds (donor `TICK`). */
export const TICK_MS = 100
/** Design box the donor's geometry is authored against, in CSS px. */
export const CANVAS_W = 96
export const CANVAS_H = 84
/** Where the 16×10 body grid starts inside that box, in CELLS (donor `OX`/`OY`). */
export const GRID_OX = 8
export const GRID_OY = 17

/** One layer: a glyph grid placed at a cell offset. */
export interface PixelFrame {
  ox: number
  oy: number
  rows: readonly string[]
}

/** A named set of layers — a body part's frames, or the shared symbol/prop table. */
export type FrameDict = Readonly<Record<string, PixelFrame>>

/** Every part group a species can address. Absent groups (`ears`/`legs` on the whale) are undefined. */
export interface SpeciesParts {
  shadow: FrameDict
  body: FrameDict
  eyes: FrameDict
  mouth?: FrameDict
  legs?: FrameDict
  ears?: FrameDict
  paws?: FrameDict
  tail?: FrameDict
  clawL?: FrameDict
  clawR?: FrameDict
}

/** Cell glyph -> CSS colour. `'#'` is the body, `'s'` its shade, `'o'` the pupil. */
export type PixelPalette = Readonly<Record<string, string>>

/** The four donor species. `whale` is this app's default (V4). */
export type SpeciesId = 'whale' | 'cat' | 'dragon' | 'clawd'

export const SPECIES_ORDER: readonly SpeciesId[] = ['whale', 'cat', 'dragon', 'clawd']

/** Per-species idle phase offset + the label the settings control shows. */
export const SPECIES_DEF: Readonly<Record<SpeciesId, { label: string; basePhase: number }>> = {
  whale: { label: 'DeepSeek Whale', basePhase: 31 },
  cat: { label: 'Gemini Cat', basePhase: 14 },
  dragon: { label: 'GPT Dragon', basePhase: 23 },
  clawd: { label: 'Claude Clawd', basePhase: 0 },
}

/** The species' part dictionaries, exactly as the donor composes them. */
export const SPECIES_PARTS: Readonly<Record<SpeciesId, SpeciesParts>> = {
  whale: {
    shadow: {
      'w12': { ox: 2, oy: 10, rows: ['hhhhhhhhhhhh'] },
      'w14': { ox: 1, oy: 10, rows: ['hhhhhhhhhhhhhh'] },
      'w10': { ox: 3, oy: 10, rows: ['hhhhhhhhhh'] },
    },
    body: {
      'stand': { ox: 2, oy: 1, rows: ['.##########.', '############', '############', '############', '############', '##UUUUUUUU##', '#UUUUUUUUUU#', '.#UUUUUUUU#.', '..TTTTTTTT..'] },
      'squash': { ox: 1, oy: 3, rows: ['..ssssssssss..', '.############.', '##############', '##############', '##UUUUUUUUUU##', '.#UUUUUUUUUU#.', '..TTTTTTTTTT..'] },
      'loaf': { ox: 2, oy: 4, rows: ['.ssssssssss.', '############', '############', '##UUUUUUUU##', '#UUUUUUUUUU#', '.TTTTTTTTTT.'] },
      'stretch': { ox: 2, oy: 0, rows: ['.s#########.', '############', '############', '############', '############', '##UUUUUUUU##', '#UUUUUUUUUU#', '.#UUUUUUUU#.', '..TTTTTTTT..'] },
      'flat': { ox: 2, oy: 7, rows: ['.ssssssssss.', '############', '#UUUUUUUUUU#'] },
      'turnL': { ox: 2, oy: 1, rows: ['.#########s.', '###########s', '###########s', '###########s', '###########s', '#UUUUUUUU##s', 'UUUUUUUUUU#s', '.UUUUUUUU#s.', '..TTTTTTTT..'] },
      'turnR': { ox: 2, oy: 1, rows: ['.s#########.', 's###########', 's###########', 's###########', 's###########', 's##UUUUUUUU#', 's#UUUUUUUUUU', '.s#UUUUUUUU.', '..TTTTTTTT..'] },
      'leanR': { ox: 2, oy: 1, rows: ['..##########', '.############', '.############', '.############', '.############', '.##UUUUUUUU##', '#UUUUUUUUUU#.', '.#UUUUUUUU#..', '..TTTTTTTT..'] },
      'leanL': { ox: 1, oy: 1, rows: ['.##########..', '############.', '############.', '############.', '############.', '##UUUUUUUU##.', '.#UUUUUUUUUU#', '..#UUUUUUUU#.', '..TTTTTTTT..'] },
      'peek': { ox: 2, oy: 2, rows: ['.##########.', '############', '############', '############', '############', '##TTTTTTTT##'] },
    },
    paws: {
      'none': { ox: 0, oy: 6, rows: ['.s', 'ss'] },
      'flap': { ox: 0, oy: 5, rows: ['ss', '.s'] },
      'cheer': { ox: 0, oy: 4, rows: ['ss............ss', '.s............s.'] },
      'up': { ox: 0, oy: 2, rows: ['ss............ss', '.s............s.'] },
      'upR': { ox: 14, oy: 4, rows: ['ss', '.s'] },
      'groom1': { ox: 0, oy: 5, rows: ['.s...........ss', 'ss...........ss'] },
      'groom2': { ox: 0, oy: 4, rows: ['.s...........ss', 'ss...........ss'] },
      'write1': { ox: 0, oy: 5, rows: ['.s...........ss', 'ss...........ss'] },
      'write2': { ox: 0, oy: 6, rows: ['.s............ss', 'ss............ss'] },
      'peekGrip': { ox: 1, oy: 7, rows: ['ss..........ss'] },
      'tuck': { ox: 1, oy: 7, rows: ['s'] },
    },
    tail: {
      'up': { ox: 13, oy: 1, rows: ['..#..#', '..####', '...##.', '..###.', '.###..', '##s...'] },
      'sway': { ox: 13, oy: 2, rows: ['...#..#', '..####.', '..###..', '.###...', '##s....'] },
      'curl': { ox: 13, oy: 3, rows: ['..#.#.', '..###.', '.###..', '##s...'] },
      'loaf': { ox: 13, oy: 5, rows: ['..#.#.', '.###..', '##s...'] },
      'puff': { ox: 13, oy: 0, rows: ['..#..#', '..####', '..###.', '.###..', '###...', '##s...'] },
    },
    eyes: {
      'loafShut': { ox: 3, oy: 5, rows: ['oo......oo'] },
      'loafHalf': { ox: 4, oy: 5, rows: ['o......o'] },
      'open': { ox: 4, oy: 3, rows: ['o......o', 'o......o'] },
      'openL': { ox: 3, oy: 3, rows: ['o......o', 'o......o'] },
      'openR': { ox: 5, oy: 3, rows: ['o......o', 'o......o'] },
      'half': { ox: 4, oy: 4, rows: ['o......o'] },
      'shut': { ox: 3, oy: 4, rows: ['oo......oo'] },
      'happy': { ox: 3, oy: 3, rows: ['.o......o.', 'o.o....o.o'] },
      'squint': { ox: 4, oy: 3, rows: ['o......o', '.o....o.', 'o......o'] },
      'wide': { ox: 3, oy: 3, rows: ['oo......oo', 'oo......oo'] },
      'peekOpen': { ox: 4, oy: 4, rows: ['o......o', 'o......o'] },
      'flatEyes': { ox: 4, oy: 8, rows: ['oo....oo'] },
      'blink': { ox: 3, oy: 4, rows: ['ss......ss'] },
      'upL': { ox: 3, oy: 2, rows: ['o......o', 'o......o'] },
      'up': { ox: 4, oy: 2, rows: ['o......o', 'o......o'] },
      'upR': { ox: 5, oy: 2, rows: ['o......o', 'o......o'] },
    },
    mouth: {
      'small': { ox: 6, oy: 5, rows: ['.ss.'] },
      'yawn': { ox: 6, oy: 5, rows: ['ssss', '.ss.'] },
    },
  },
  cat: {
    shadow: {
      'w12': { ox: 2, oy: 10, rows: ['hhhhhhhhhhhh'] },
      'w14': { ox: 1, oy: 10, rows: ['hhhhhhhhhhhhhh'] },
      'w10': { ox: 3, oy: 10, rows: ['hhhhhhhhhh'] },
    },
    ears: {
      'stand': { ox: 2, oy: -1, rows: ['#..........#', '##........##'] },
      'nod': { ox: 2, oy: 0, rows: ['#..........#', '##........##'] },
      'loaf': { ox: 2, oy: 2, rows: ['#..........#', '##........##'] },
      'airplane': { ox: 0, oy: 0, rows: ['##............##', '###..........###'] },
      'peek': { ox: 2, oy: 1, rows: ['#..........#', '##........##'] },
      'flat': { ox: 1, oy: 6, rows: ['#............#'] },
      'twitchL': { ox: 2, oy: -1, rows: ['...........#', '##........##'] },
      'twitchR': { ox: 2, oy: -1, rows: ['#...........', '##........##'] },
    },
    body: {
      'stand': { ox: 2, oy: 1, rows: ['############', '############', '############', '############', '############', '############', '############'] },
      'loaf': { ox: 1, oy: 4, rows: ['.ssssssssssss.', '##############', '##############', '##############', '##############', '##############'] },
      'stretch': { ox: 2, oy: 0, rows: ['s###########', '############', '############', '.###########', '.###########', '..##########', '############', '############'] },
      'turnL': { ox: 2, oy: 1, rows: ['###########s', '###########s', '###########s', '###########s', '###########s', '###########s', '###########s'] },
      'turnR': { ox: 2, oy: 1, rows: ['s###########', 's###########', 's###########', 's###########', 's###########', 's###########', 's###########'] },
      'leanR': { ox: 2, oy: 1, rows: ['.############', '.############', '.############', '.############', '############.', '############.', '############.'] },
      'leanL': { ox: 1, oy: 1, rows: ['############.', '############.', '############.', '############.', '.############', '.############', '.############'] },
      'squash': { ox: 1, oy: 2, rows: ['.ssssssssssss.', '##############', '##############', '##############', '##############', '##############', '##############'] },
      'flat': { ox: 2, oy: 7, rows: ['ssssssssssss', '############', '############'] },
      'peek': { ox: 2, oy: 2, rows: ['############', '############', '############', '############', '############', '############'] },
    },
    eyes: {
      'loafShut': { ox: 3, oy: 6, rows: ['oo......oo'] },
      'loafHalf': { ox: 4, oy: 6, rows: ['o......o'] },
      'open': { ox: 4, oy: 3, rows: ['o......o', 'o......o'] },
      'openL': { ox: 3, oy: 3, rows: ['o......o', 'o......o'] },
      'openR': { ox: 5, oy: 3, rows: ['o......o', 'o......o'] },
      'half': { ox: 4, oy: 4, rows: ['o......o'] },
      'shut': { ox: 3, oy: 4, rows: ['oo......oo'] },
      'happy': { ox: 3, oy: 3, rows: ['.o......o.', 'o.o....o.o'] },
      'squint': { ox: 4, oy: 3, rows: ['o......o', '.o....o.', 'o......o'] },
      'wide': { ox: 3, oy: 3, rows: ['oo......oo', 'oo......oo'] },
      'peekOpen': { ox: 4, oy: 4, rows: ['o......o', 'o......o'] },
      'flatEyes': { ox: 4, oy: 8, rows: ['oo....oo'] },
      'blink': { ox: 3, oy: 4, rows: ['ss......ss'] },
      'upL': { ox: 3, oy: 2, rows: ['o......o', 'o......o'] },
      'up': { ox: 4, oy: 2, rows: ['o......o', 'o......o'] },
      'upR': { ox: 5, oy: 2, rows: ['o......o', 'o......o'] },
    },
    paws: {
      'none': { ox: 0, oy: 0, rows: [] },
      'groom1': { ox: 12, oy: 4, rows: ['ss', 'ss'] },
      'groom2': { ox: 12, oy: 3, rows: ['ss', 'ss'] },
      'cheer': { ox: 0, oy: 2, rows: ['#..............#', '#..............#'] },
      'up': { ox: 0, oy: -1, rows: ['##............##', '##............##'] },
      'peekGrip': { ox: 1, oy: 7, rows: ['ss..........ss'] },
      'write1': { ox: 13, oy: 5, rows: ['ss', 'ss'] },
      'write2': { ox: 14, oy: 6, rows: ['ss', 'ss'] },
      'upR': { ox: 14, oy: 0, rows: ['##', '##'] },
    },
    tail: {
      'up': { ox: 14, oy: 3, rows: ['.s', '.#', '.#', '##'] },
      'sway': { ox: 14, oy: 3, rows: ['.#', '.#', 's#', '#.'] },
      'curl': { ox: 14, oy: 4, rows: ['##', '.#', 's#'] },
      'loaf': { ox: 14, oy: 6, rows: ['.#', '.#', 's#'] },
      'puff': { ox: 14, oy: 2, rows: ['.#', '##', '##', 's#', '#.'] },
    },
    mouth: {
      'small': { ox: 6, oy: 5, rows: ['.ss.'] },
      'yawn': { ox: 6, oy: 5, rows: ['ssss', '.ss.'] },
    },
    legs: {
      'stand': { ox: 2, oy: 8, rows: ['.#.#....#.#.', '.#.#....#.#.'] },
      'crouch': { ox: 2, oy: 9, rows: ['.#.#....#.#.'] },
      'tuck': { ox: 2, oy: 8, rows: ['..#.#..#.#..', '..#.#..#.#..'] },
      'walkA': { ox: 2, oy: 8, rows: ['.#.s....#.s.', '.#......#...'] },
      'walkB': { ox: 2, oy: 8, rows: ['.s.#....s.#.', '...#......#.'] },
      'dangle': { ox: 2, oy: 8, rows: ['.#.#....#.#.', '.#.#........', '.#.#........'] },
      'dangle2': { ox: 2, oy: 8, rows: ['.#.#....#.#.', '........#.#.', '........#.#.'] },
      'flailA': { ox: 2, oy: 8, rows: ['#...#..#...#', '#..........#'] },
      'flailB': { ox: 2, oy: 8, rows: ['..#.#..#.#..', '....#..#....'] },
      'flailC': { ox: 2, oy: 8, rows: ['#..#....#..#', '...#....#..#'] },
    },
  },
  dragon: {
    shadow: {
      'w12': { ox: 2, oy: 10, rows: ['hhhhhhhhhhhh'] },
      'w14': { ox: 1, oy: 10, rows: ['hhhhhhhhhhhhhh'] },
      'w10': { ox: 3, oy: 10, rows: ['hhhhhhhhhh'] },
    },
    ears: {
      'stand': { ox: 1, oy: -1, rows: ['.T............T.', '..XT........TX..'] },
      'nod': { ox: 1, oy: 0, rows: ['.T............T.', '..XT........TX..'] },
      'loaf': { ox: 1, oy: 0, rows: ['.T............T.', '..XT........TX..'] },
      'airplane': { ox: 1, oy: -1, rows: ['T..............T', '.XT..........TX.'] },
      'peek': { ox: 1, oy: 1, rows: ['.T............T.', '..XT........TX..'] },
      'flat': { ox: 1, oy: 6, rows: ['.T............T.'] },
      'twitchL': { ox: 1, oy: -1, rows: ['.E............T.', '..XT........TX..'] },
      'twitchR': { ox: 1, oy: -1, rows: ['.T............E.', '..XT........TX..'] },
    },
    body: {
      'stand': { ox: 2, oy: 1, rows: ['############', '############', '############', '############', '###UUUUUU###', '###qqqqqq###', '###UUUUUU###'] },
      'squash': { ox: 1, oy: 2, rows: ['.ssssssssssss.', '##############', '##############', '####UUUUUU####', '####qqqqqq####', '####UUUUUU####'] },
      'loaf': { ox: 1, oy: 2, rows: ['.ssssssssssss.', '##############', '##############', '####UUUUUU####', '####qqqqqq####', '####UUUUUU####'] },
      'stretch': { ox: 2, oy: 0, rows: ['s###########', '############', '############', '.###########', '.###########', '..###UUUUUU#', '###qqqqqq###', '###UUUUUU###'] },
      'flat': { ox: 2, oy: 7, rows: ['ssssssssssss', '############', '###UUUUUU###'] },
      'turnL': { ox: 2, oy: 1, rows: ['###########s', '###########s', '###########s', '###########s', '##UUUUUU###s', '##qqqqqq###s', '##UUUUUU###s'] },
      'turnR': { ox: 2, oy: 1, rows: ['s###########', 's###########', 's###########', 's###########', 's###UUUUUU##', 's###qqqqqq##', 's###UUUUUU##'] },
      'leanR': { ox: 2, oy: 1, rows: ['.############', '.############', '.############', '.############', '###UUUUUU###.', '###qqqqqq###.', '###UUUUUU###.'] },
      'leanL': { ox: 1, oy: 1, rows: ['############.', '############.', '############.', '############.', '.###UUUUUU###', '.###qqqqqq###', '.###UUUUUU###'] },
      'peek': { ox: 2, oy: 2, rows: ['############', '############', '############', '############', '###UUUUUU###', '###qqqqqq###'] },
    },
    legs: {
      'stand': { ox: 2, oy: 8, rows: ['.##......##.', '.##......##.'] },
      'crouch': { ox: 2, oy: 9, rows: ['.##......##.'] },
      'tuck': { ox: 2, oy: 8, rows: ['..##....##..', '..##....##..'] },
      'walkA': { ox: 2, oy: 8, rows: ['.##......ss.', '.##.........'] },
      'walkB': { ox: 2, oy: 8, rows: ['.ss......##.', '.........##.'] },
      'dangle': { ox: 2, oy: 8, rows: ['.##......##.', '.##.........', '.##.........'] },
      'dangle2': { ox: 2, oy: 8, rows: ['.##......##.', '.........##.', '.........##.'] },
      'flailA': { ox: 2, oy: 8, rows: ['##........##', '##........##'] },
      'flailB': { ox: 2, oy: 8, rows: ['..##....##..', '...##..##...'] },
      'flailC': { ox: 2, oy: 8, rows: ['##..##....##', '...##....##.'] },
    },
    paws: {
      'none': { ox: 0, oy: 2, rows: ['X..............X', 'Xq............qX', '.X............X.'] },
      'cheer': { ox: 0, oy: 0, rows: ['X..............X', 'Xq............qX', '.XX..........XX.'] },
      'up': { ox: -1, oy: 1, rows: ['XX..............XX', 'Xqq............qqX', '.XX............XX.'] },
      'upR': { ox: 0, oy: 0, rows: ['..............XX', '.............qX', '.............X.'] },
      'groom1': { ox: 0, oy: 2, rows: ['X..............X', 'Xq...........ss', '.X...........ss'] },
      'groom2': { ox: 0, oy: 1, rows: ['X..............X', 'Xq...........ss', '.X...........ss'] },
      'write1': { ox: 0, oy: 3, rows: ['X..............', 'Xq...........ss', '.X...........ss'] },
      'write2': { ox: 0, oy: 3, rows: ['X..............', 'Xq............ss', '.X............ss'] },
      'peekGrip': { ox: 1, oy: 7, rows: ['ss..........ss'] },
      'tuck': { ox: 1, oy: 4, rows: ['X............X', 'X............X'] },
    },
    tail: {
      'up': { ox: 14, oy: 4, rows: ['...T', '..XT', '.##.', '##s.'] },
      'sway': { ox: 14, oy: 5, rows: ['...T', '.##T', '##s.'] },
      'curl': { ox: 14, oy: 6, rows: ['.##T', '##s.'] },
      'loaf': { ox: 14, oy: 6, rows: ['.##T', '##s.'] },
      'puff': { ox: 14, oy: 3, rows: ['...T', '..#T', '.##.', '##s.'] },
    },
    eyes: {
      'loafShut': { ox: 3, oy: 6, rows: ['oo......oo'] },
      'loafHalf': { ox: 4, oy: 6, rows: ['o......o'] },
      'open': { ox: 4, oy: 3, rows: ['o......o', 'o......o'] },
      'openL': { ox: 3, oy: 3, rows: ['o......o', 'o......o'] },
      'openR': { ox: 5, oy: 3, rows: ['o......o', 'o......o'] },
      'half': { ox: 4, oy: 4, rows: ['o......o'] },
      'shut': { ox: 3, oy: 4, rows: ['oo......oo'] },
      'happy': { ox: 3, oy: 3, rows: ['.o......o.', 'o.o....o.o'] },
      'squint': { ox: 4, oy: 3, rows: ['o......o', '.o....o.', 'o......o'] },
      'wide': { ox: 3, oy: 3, rows: ['oo......oo', 'oo......oo'] },
      'peekOpen': { ox: 4, oy: 4, rows: ['o......o', 'o......o'] },
      'flatEyes': { ox: 4, oy: 8, rows: ['oo....oo'] },
      'blink': { ox: 3, oy: 4, rows: ['ss......ss'] },
      'upL': { ox: 3, oy: 2, rows: ['o......o', 'o......o'] },
      'up': { ox: 4, oy: 2, rows: ['o......o', 'o......o'] },
      'upR': { ox: 5, oy: 2, rows: ['o......o', 'o......o'] },
    },
    mouth: {
      'small': { ox: 6, oy: 5, rows: ['.ss.'] },
      'yawn': { ox: 6, oy: 5, rows: ['ssss', '.ss.'] },
    },
  },
  clawd: {
    shadow: {
      'w12': { ox: 2, oy: 10, rows: ['hhhhhhhhhhhh'] },
      'w14': { ox: 1, oy: 10, rows: ['hhhhhhhhhhhhhh'] },
      'w10': { ox: 3, oy: 10, rows: ['hhhhhhhhhh'] },
    },
    body: {
      'stand': { ox: 2, oy: 0, rows: ['############', '############', '############', '############', '############', '############', '############', '############'] },
      'tall': { ox: 2, oy: -1, rows: ['############', '############', '############', '############', '############', '############', '############', '############', '############'] },
      'squash': { ox: 1, oy: 2, rows: ['.ssssssssssss.', '##############', '##############', '##############', '##############', '##############', '##############'] },
      'squash2': { ox: 1, oy: 4, rows: ['.ssssssssssss.', '##############', '##############', '##############', '##############'] },
      'flat': { ox: 2, oy: 7, rows: ['ssssssssssss', '############', '############'] },
      'turnL': { ox: 2, oy: 0, rows: ['###########s', '###########s', '###########s', '###########s', '###########s', '###########s', '###########s', '###########s'] },
      'turnR': { ox: 2, oy: 0, rows: ['s###########', 's###########', 's###########', 's###########', 's###########', 's###########', 's###########', 's###########'] },
      'leanR': { ox: 2, oy: 0, rows: ['.############', '.############', '.############', '.############', '############.', '############.', '############.', '############.'] },
      'leanL': { ox: 1, oy: 0, rows: ['############.', '############.', '############.', '############.', '.############', '.############', '.############', '.############'] },
      'peek': { ox: 2, oy: 2, rows: ['############', '############', '############', '############', '############', '############'] },
    },
    eyes: {
      'open': { ox: 4, oy: 2, rows: ['o......o', 'o......o'] },
      'openL': { ox: 3, oy: 2, rows: ['o......o', 'o......o'] },
      'openR': { ox: 5, oy: 2, rows: ['o......o', 'o......o'] },
      'half': { ox: 4, oy: 3, rows: ['o......o'] },
      'shut': { ox: 3, oy: 3, rows: ['oo......oo'] },
      'happy': { ox: 3, oy: 2, rows: ['.o......o.', 'o.o....o.o'] },
      'squint': { ox: 4, oy: 2, rows: ['o......o', '.o....o.', 'o......o'] },
      'wide': { ox: 3, oy: 2, rows: ['oo......oo', 'oo......oo'] },
      'peekOpen': { ox: 4, oy: 4, rows: ['o......o', 'o......o'] },
      'peekHalf': { ox: 4, oy: 5, rows: ['o......o'] },
      'flatEyes': { ox: 4, oy: 8, rows: ['oo....oo'] },
      'blink': { ox: 3, oy: 3, rows: ['ss......ss'] },
      'upL': { ox: 3, oy: 1, rows: ['o......o', 'o......o'] },
      'up': { ox: 4, oy: 1, rows: ['o......o', 'o......o'] },
      'upR': { ox: 5, oy: 1, rows: ['o......o', 'o......o'] },
    },
    mouth: {
      'small': { ox: 6, oy: 5, rows: ['.ss.'] },
      'yawn': { ox: 6, oy: 5, rows: ['ssss', '.ss.'] },
    },
    legs: {
      'stand': { ox: 2, oy: 8, rows: ['.#.#....#.#.', '.#.#....#.#.'] },
      'crouch': { ox: 2, oy: 9, rows: ['.#.#....#.#.'] },
      'tuck': { ox: 2, oy: 8, rows: ['..#.#..#.#..', '..#.#..#.#..'] },
      'walkA': { ox: 2, oy: 8, rows: ['.#.s....#.s.', '.#......#...'] },
      'walkB': { ox: 2, oy: 8, rows: ['.s.#....s.#.', '...#......#.'] },
      'dangle': { ox: 2, oy: 8, rows: ['.#.#....#.#.', '.#.#........', '.#.#........'] },
      'dangle2': { ox: 2, oy: 8, rows: ['.#.#....#.#.', '........#.#.', '........#.#.'] },
      'flailA': { ox: 2, oy: 8, rows: ['#...#..#...#', '#..........#'] },
      'flailB': { ox: 2, oy: 8, rows: ['..#.#..#.#..', '....#..#....'] },
      'flailC': { ox: 2, oy: 8, rows: ['#..#....#..#', '...#....#..#'] },
    },
    clawL: {
      'stub': { ox: 0, oy: 5, rows: ['##', '##'] },
      'front': { ox: 0, oy: 5, rows: ['ss', 'ss'] },
      'up': { ox: 0, oy: -2, rows: ['##', '##', '#.'] },
      'peekGrip': { ox: 1, oy: 7, rows: ['ss'] },
      'flatLeft': { ox: 0, oy: 8, rows: ['ss'] },
      'open': { ox: 0, oy: 4, rows: ['##', '.#', '##'] },
    },
    clawR: {
      'stub': { ox: 14, oy: 5, rows: ['##', '##'] },
      'front': { ox: 14, oy: 5, rows: ['ss', 'ss'] },
      'up': { ox: 14, oy: -2, rows: ['##', '##', '.#'] },
      'low': { ox: 14, oy: 8, rows: ['###', '###'] },
      'reach1': { ox: 14, oy: 4, rows: ['...##', '#####'] },
      'write1': { ox: 13, oy: 6, rows: ['ss', 'ss'] },
      'write2': { ox: 14, oy: 5, rows: ['ss', 'ss'] },
      'peekGrip': { ox: 13, oy: 7, rows: ['ss'] },
      'flatRight': { ox: 14, oy: 8, rows: ['ss'] },
      'open': { ox: 14, oy: 4, rows: ['##', '#.', '##'] },
      'waveOut': { ox: 14, oy: -1, rows: ['.##', '.##', '#..'] },
    },
  },
}

/** One palette per species (donor `PALETTES`). */
export const PALETTES: Readonly<Record<SpeciesId, PixelPalette>> = {
  whale: {
    'k': '#9c958c',
    'w': '#fbf8f1',
    'c': '#ecdfc6',
    'g': '#a8a194',
    'B': '#5b8fb9',
    'b': '#cfe3ee',
    'r': '#cc4f45',
    'y': '#e8b64a',
    'h': 'rgba(20, 20, 19, 0.20)',
    'd': '#9a8e80',
    'D': '#6f8ca6',
    'p': '#ef9aa6',
    'n': '#8b5e3c',
    'l': '#6a6158',
    'e': '#78716a',
    'F': '#9e3324',
    'f': '#c9642a',
    'Y': '#e0a23c',
    'V': '#fff1dc',
    'm': 'rgba(120, 112, 104, 0.55)',
    'G': '#7dff9b',
    't': 'rgba(125, 255, 155, 0.38)',
    'N': '#ff6bd6',
    'u': 'rgba(255, 107, 214, 0.38)',
    'W': '#effff3',
    'Z': '#232120',
    'z': '#756f69',
    'A': '#3d8bff',
    'E': '#d6e8ff',
    'C': '#2753a8',
    'i': 'rgba(80, 150, 255, 0.78)',
    'I': 'rgba(80, 150, 255, 0.32)',
    'L': '#ff3b30',
    'H': '#ffd6d2',
    'x': '#b3312a',
    'j': 'rgba(255, 80, 60, 0.78)',
    'J': 'rgba(255, 80, 60, 0.32)',
    'P': '#d87e64',
    'M': '#ded6cc',
    'R': '#ff3b4f',
    'a': '#c6d9f7',
    'v': '#788eac',
    'K': '#9b72f2',
    'S': '#3f7f5c',
    '#': '#4e6fff',
    's': '#3450cf',
    'o': '#141413',
    'O': '#4e6fff',
    'q': '#86a2ff',
    'Q': '#c7d6ff',
    'U': '#e5f0ff',
    'T': '#a8cbff',
    'X': '#38bdf8',
  },
  cat: {
    'k': '#a89fc4',
    'w': '#fbf8f1',
    'c': '#ecdfc6',
    'g': '#a8a194',
    'B': '#6a8fd6',
    'b': '#cfe3ee',
    'r': '#cc4f45',
    'y': '#e8b64a',
    'h': 'rgba(20, 20, 19, 0.20)',
    'd': '#9a8e80',
    'D': '#6f8ca6',
    'p': '#ef9aa6',
    'n': '#8b5e3c',
    'l': '#6a6158',
    'e': '#78716a',
    'F': '#9e3324',
    'f': '#c9642a',
    'Y': '#e0a23c',
    'V': '#fff1dc',
    'm': 'rgba(120, 112, 104, 0.55)',
    'G': '#7dff9b',
    't': 'rgba(125, 255, 155, 0.38)',
    'N': '#ff6bd6',
    'u': 'rgba(255, 107, 214, 0.38)',
    'W': '#effff3',
    'Z': '#232120',
    'z': '#756f69',
    'A': '#3d8bff',
    'E': '#d6e8ff',
    'C': '#2753a8',
    'i': 'rgba(80, 150, 255, 0.78)',
    'I': 'rgba(80, 150, 255, 0.32)',
    'L': '#ff3b30',
    'H': '#ffd6d2',
    'x': '#b3312a',
    'j': 'rgba(255, 80, 60, 0.78)',
    'J': 'rgba(255, 80, 60, 0.32)',
    'P': '#d87e64',
    'M': '#ded6cc',
    'R': '#ff3b4f',
    'a': '#c6d9f7',
    'v': '#788eac',
    'K': '#9b72f2',
    'S': '#3f7f5c',
    '#': '#947fd6',
    's': '#735eb5',
    'o': '#141413',
    'O': '#947fd6',
    'q': '#b6a7e6',
    'Q': '#d9cff6',
  },
  dragon: {
    'k': '#9c958c',
    'w': '#fbf8f1',
    'c': '#ecdfc6',
    'g': '#a8a194',
    'B': '#5b8fb9',
    'b': '#cfe3ee',
    'r': '#cc4f45',
    'y': '#e8b64a',
    'h': 'rgba(20, 20, 19, 0.20)',
    'd': '#9a8e80',
    'D': '#6f8ca6',
    'p': '#ef9aa6',
    'n': '#8b5e3c',
    'l': '#6a6158',
    'e': '#78716a',
    'F': '#9e3324',
    'f': '#c9642a',
    'Y': '#e0a23c',
    'V': '#fff1dc',
    'm': 'rgba(120, 112, 104, 0.55)',
    'G': '#7dff9b',
    't': 'rgba(125, 255, 155, 0.38)',
    'N': '#ff6bd6',
    'u': 'rgba(255, 107, 214, 0.38)',
    'W': '#effff3',
    'Z': '#232120',
    'z': '#756f69',
    'A': '#3d8bff',
    'E': '#d6e8ff',
    'C': '#2753a8',
    'i': 'rgba(80, 150, 255, 0.78)',
    'I': 'rgba(80, 150, 255, 0.32)',
    'L': '#ff3b30',
    'H': '#ffd6d2',
    'x': '#b3312a',
    'j': 'rgba(255, 80, 60, 0.78)',
    'J': 'rgba(255, 80, 60, 0.32)',
    'P': '#d87e64',
    'M': '#ded6cc',
    'R': '#ff3b4f',
    'a': '#c6d9f7',
    'v': '#788eac',
    'K': '#9b72f2',
    'S': '#3f7f5c',
    '#': '#d7dfef',
    's': '#95a1c2',
    'o': '#1e1936',
    'O': '#c6cce6',
    'q': '#bfbde6',
    'Q': '#e2e1f7',
    'U': '#edf1fc',
    'T': '#a3a5d6',
    'X': '#818ab2',
  },
  clawd: {
    'k': '#9c958c',
    'w': '#fbf8f1',
    'c': '#ecdfc6',
    'g': '#a8a194',
    'B': '#5b8fb9',
    'b': '#cfe3ee',
    'r': '#cc4f45',
    'y': '#e8b64a',
    'h': 'rgba(20, 20, 19, 0.20)',
    'd': '#9a8e80',
    'D': '#6f8ca6',
    'p': '#ef9aa6',
    'n': '#8b5e3c',
    'l': '#6a6158',
    'e': '#78716a',
    'F': '#9e3324',
    'f': '#c9642a',
    'Y': '#e0a23c',
    'V': '#fff1dc',
    'm': 'rgba(120, 112, 104, 0.55)',
    'G': '#7dff9b',
    't': 'rgba(125, 255, 155, 0.38)',
    'N': '#ff6bd6',
    'u': 'rgba(255, 107, 214, 0.38)',
    'W': '#effff3',
    'Z': '#232120',
    'z': '#756f69',
    'A': '#3d8bff',
    'E': '#d6e8ff',
    'C': '#2753a8',
    'i': 'rgba(80, 150, 255, 0.78)',
    'I': 'rgba(80, 150, 255, 0.32)',
    'L': '#ff3b30',
    'H': '#ffd6d2',
    'x': '#b3312a',
    'j': 'rgba(255, 80, 60, 0.78)',
    'J': 'rgba(255, 80, 60, 0.32)',
    'P': '#d87e64',
    'M': '#ded6cc',
    'R': '#ff3b4f',
    'a': '#c6d9f7',
    'v': '#788eac',
    'K': '#9b72f2',
    'S': '#3f7f5c',
    '#': '#d97757',
    's': '#bf684c',
    'o': '#141413',
    'O': '#d97757',
    'q': '#e8a88e',
    'Q': '#f1cbbb',
  },
}

/** Emotes the poses draw above the pet (donor `SYMS`). */
export const SYMBOLS: FrameDict = {
  'heart': { ox: 5, oy: -7, rows: ['.r.r.', 'rrrrr', '.rrr.', '..r..'] },
  'spark': { ox: 5, oy: -8, rows: ['..y..', '..y..', 'yyyyy', '..y..', '..y..'] },
  'bang': { ox: 6, oy: -8, rows: ['.r.', '.r.', '.r.', '...', '.r.'] },
  'q': { ox: 5, oy: -9, rows: ['.kkk.', 'k...k', '...k.', '..k..', '.....', '..k..'] },
  'note': { ox: 5, oy: -8, rows: ['..kk.', '..k.k', '..k..', 'kkk..', 'kk...'] },
  'sweat': { ox: 13, oy: -4, rows: ['.B.', 'BbB', 'BbB', '.B.'] },
  'tilde': { ox: 5, oy: -7, rows: ['.k...', 'k.k.k', '...k.'] },
  'z1': { ox: 10, oy: -6, rows: ['kkkk', '..k.', '.k..', 'kkkk'] },
  'z2': { ox: 12, oy: -9, rows: ['kkk', '.k.', 'kkk'] },
}

/** Props the poses need (donor `PROPS`). */
export const PROPS: FrameDict = {
  'whaleSpout0': { ox: 5, oy: -3, rows: ['.B..B.', '..AA..', '..BA..', '..AA..'] },
  'whaleSpout1': { ox: 4, oy: -5, rows: ['.B....B.', 'B.A..A.B', '..AB.BA.', '...AA...', '...BA...', '...AA...'] },
  'whaleSpout2': { ox: 3, oy: -5, rows: ['..B....B..', '.A......A.', 'B...BB...B', '....AA....', '.B..BA..B.', '....AA....'] },
}

/**
 * Composite a layer stack onto a 2D context
 onto a 2D context
 onto a 2D context — the donor's `drawLayerSet`, unchanged in
 * behaviour: skip transparent cells, and run-length-merge horizontally adjacent cells of
 * one colour into a single `fillRect` so a 16×10 pet costs a handful of fills per tick.
 *
 * `oxGrid`/`oyGrid` place the body grid inside the canvas, in CELLS; `pxSize` is the cell
 * size in CSS px (the canvas is already scaled for device pixel ratio by the caller).
 */
export function drawPixelLayers(
  ctx: CanvasRenderingContext2D,
  oxGrid: number,
  oyGrid: number,
  pxSize: number,
  palette: PixelPalette,
  layers: readonly (PixelFrame | null | undefined)[],
): void {
  let lastFill = ''
  for (const part of layers) {
    if (!part || !part.rows.length) continue
    for (let ry = 0; ry < part.rows.length; ry++) {
      const row = part.rows[ry] as string
      const py = (oyGrid + part.oy + ry) * pxSize
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx] as string
        if (ch === '.' || ch === ' ') continue
        const color = palette[ch]
        if (!color) continue
        const gx = part.ox + rx
        // Extend the run while the next cell is the SAME colour: one fill per run.
        let run = 1
        while (rx + run < row.length) {
          const next = row[rx + run] as string
          if (next === '.' || next === ' ') break
          if (palette[next] !== color) break
          run++
        }
        if (color !== lastFill) ctx.fillStyle = lastFill = color
        ctx.fillRect((oxGrid + gx) * pxSize, py, pxSize * run, pxSize)
        rx += run - 1
      }
    }
  }
}
