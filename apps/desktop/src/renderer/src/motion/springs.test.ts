import { describe, expect, it } from 'vitest'
import {
  SPRING_PRESETS,
  SPRING_PRESET_NAMES,
  clearSpringCache,
  isSpringPresetName,
  springLinear,
} from './springs'

/**
 * Golden tests for the ported spring solver.
 *
 * The numbers in `DONOR_GOLDEN` were produced by running the DONOR file itself — the
 * read-only clone at `_research/obsidian-prism/motion-engine.js` (v1.0.9-beta.2) — in
 * node, not by running this port:
 *
 *   const me = require('./motion-engine.cjs')
 *   me.springLinear({ preset: 'bouncy' }).easing / .durationMs
 *
 * A mismatch is a PORT BUG. Never re-baseline these values from our own output.
 */

interface GoldenCase {
  /** Absent for the constant-only branches. */
  durationMs?: number
  easing: string
}

const DONOR_GOLDEN: Record<string, GoldenCase> = {
  "bouncy": {
    "durationMs": 917,
    "easing": "linear(0, 0.0888, 0.2942, 0.5388, 0.7675, 0.9488, 1.0704, 1.1349, 1.153, 1.1391, 1.1075, 1.0701, 1.0352, 1.0076, 0.9891, 0.9793, 0.9766, 0.9788, 0.9836, 0.9893, 0.9947, 0.9989, 1.0017, 1.0032, 1.0036, 1.0032, 1.0025, 1.0016, 1.0008, 1.0002, 0.9997, 0.9995, 0.9995, 0.9995, 0.9996, 0.9998, 0.9999, 1, 1, 1)"
  },
  "micro": {
    "durationMs": 679,
    "easing": "linear(0, 0.0662, 0.221, 0.411, 0.5993, 0.7635, 0.8929, 0.9851, 1.0434, 1.0737, 1.0832, 1.0788, 1.0665, 1.0508, 1.035, 1.0211, 1.01, 1.0019, 0.9968, 0.9941, 0.9931, 0.9934, 0.9943, 0.9956, 0.9969, 0.9981, 0.9991, 0.9998, 1.0002, 1.0005, 1.0006, 1.0006, 1.0005, 1.0004, 1.0003, 1.0002, 1.0001, 1, 1, 1)"
  },
  "default": {
    "durationMs": 779,
    "easing": "linear(0, 0.0635, 0.2106, 0.3904, 0.5685, 0.7249, 0.8501, 0.942, 1.0035, 1.0397, 1.0565, 1.06, 1.055, 1.0456, 1.0347, 1.0242, 1.0151, 1.0079, 1.0027, 0.9993, 0.9974, 0.9965, 0.9964, 0.9968, 0.9974, 0.998, 0.9986, 0.9992, 0.9996, 0.9999, 1.0001, 1.0002, 1.0002, 1.0002, 1.0002, 1.0002, 1.0001, 1.0001, 1, 1)"
  },
  "snappy": {
    "durationMs": 617,
    "easing": "linear(0, 0.0488, 0.1631, 0.3057, 0.4523, 0.588, 0.7051, 0.8007, 0.8751, 0.9302, 0.969, 0.9947, 1.0103, 1.0186, 1.0219, 1.0218, 1.0198, 1.0169, 1.0136, 1.0105, 1.0077, 1.0053, 1.0035, 1.0021, 1.001, 1.0003, 0.9999, 0.9997, 0.9995, 0.9995, 0.9995, 0.9996, 0.9997, 0.9997, 0.9998, 0.9999, 0.9999, 0.9999, 1, 1)"
  },
  "gentle": {
    "durationMs": 821,
    "easing": "linear(0, 0.046, 0.1542, 0.2901, 0.4309, 0.5627, 0.678, 0.7738, 0.8498, 0.9077, 0.9499, 0.9792, 0.9983, 1.0099, 1.0159, 1.0181, 1.0179, 1.0162, 1.0139, 1.0113, 1.0088, 1.0066, 1.0047, 1.0032, 1.002, 1.0012, 1.0006, 1.0001, 0.9999, 0.9997, 0.9997, 0.9997, 0.9997, 0.9997, 0.9998, 0.9998, 0.9999, 0.9999, 0.9999, 1)"
  },
  "indicator": {
    "durationMs": 592,
    "easing": "linear(0, 0.0459, 0.153, 0.2868, 0.4249, 0.5538, 0.6666, 0.7604, 0.8353, 0.8928, 0.9354, 0.9657, 0.9862, 0.9994, 1.0071, 1.011, 1.0123, 1.0121, 1.0109, 1.0093, 1.0076, 1.006, 1.0045, 1.0033, 1.0023, 1.0015, 1.0009, 1.0005, 1.0002, 1, 0.9999, 0.9999, 0.9998, 0.9998, 0.9999, 0.9999, 0.9999, 0.9999, 0.9999, 1)"
  },
  "custom": {
    "durationMs": 779,
    "easing": "linear(0, 0.0587, 0.2987, 0.595, 0.8604, 1.0496, 1.152, 1.1802, 1.1578, 1.11, 1.0575, 1.0136, 0.9843, 0.9702, 0.9683, 0.974, 0.9831, 0.9922, 0.9994, 1.0038, 1.0056, 1.0055, 1.0042, 1.0025, 1.001, 0.9998, 0.9992, 0.999, 0.9991, 0.9993, 0.9996, 0.9999, 1.0001, 1.0002, 1.0002, 1.0002, 1.0001, 1.0001, 1, 1)"
  },
  overdamped: { easing: 'linear(0, 0.1436, 0.2925, 0.4156, 0.5173, 0.6013, 0.6707, 0.728, 0.7754, 0.8145, 0.8468, 0.8734, 0.8955, 0.9137, 0.9287, 0.9411, 0.9513, 0.9598, 0.9668, 0.9726, 0.9774, 0.9813, 0.9846, 0.9872, 0.9895, 0.9913, 0.9928, 0.9941, 0.9951, 0.9959, 0.9967, 0.9972, 0.9977, 0.9981, 0.9984, 0.9987, 0.9989, 0.9991, 0.9993, 1)' },
  critical: { easing: 'linear(0, 0.0416, 0.1356, 0.2501, 0.3668, 0.4759, 0.5728, 0.6559, 0.7256, 0.7829, 0.8295, 0.8668, 0.8965, 0.9199, 0.9383, 0.9526, 0.9637, 0.9723, 0.9789, 0.9839, 0.9878, 0.9908, 0.993, 0.9947, 0.996, 0.997, 0.9978, 0.9983, 0.9987, 0.9991, 0.9993, 0.9995, 0.9996, 0.9997, 0.9998, 0.9998, 0.9999, 0.9999, 0.9999, 1)' },
  "bouncy12": {
    "durationMs": 917,
    "easing": "linear(0, 0.6681, 1.1383, 1.0838, 0.9867, 0.9821, 0.9998, 1.0033, 1.0005, 0.9995, 0.9998, 1)"
  }
}

describe('springLinear — the donor solver, six presets', () => {
  it('keeps the six donor presets at their donor constants', () => {
    expect(SPRING_PRESETS.bouncy).toEqual({ stiffness: 380, damping: 20, mass: 1 })
    expect(SPRING_PRESETS.micro).toEqual({ stiffness: 440, damping: 24, mass: 0.85 })
    expect(SPRING_PRESETS.default).toEqual({ stiffness: 380, damping: 26, mass: 1 })
    expect(SPRING_PRESETS.snappy).toEqual({ stiffness: 420, damping: 30, mass: 0.9 })
    expect(SPRING_PRESETS.gentle).toEqual({ stiffness: 260, damping: 26, mass: 1.05 })
    expect(SPRING_PRESETS.indicator).toEqual({ stiffness: 430, damping: 32, mass: 0.9 })
    expect(SPRING_PRESET_NAMES).toHaveLength(6)
  })

  it.each([...SPRING_PRESET_NAMES])('%s matches the donor easing and settle time', (preset) => {
    clearSpringCache()
    const solved = springLinear({ preset })
    expect(solved.easing).toBe(DONOR_GOLDEN[preset]?.easing)
    expect(solved.durationMs).toBe(DONOR_GOLDEN[preset]?.durationMs)
    expect(solved.samples).toHaveLength(40)
    expect(solved.samples[0]).toBe(0)
    expect(solved.samples[39]).toBe(1)
  })

  it('accepts a bare preset name as shorthand for { preset }', () => {
    expect(springLinear('snappy').easing).toBe(DONOR_GOLDEN.snappy?.easing)
    expect(springLinear('snappy').easing).toBe(springLinear({ preset: 'snappy' }).easing)
  })

  it('matches the donor for explicit physics with an initial velocity', () => {
    clearSpringCache()
    const solved = springLinear({ stiffness: 500, damping: 18, mass: 0.7, velocity: -4 })
    expect(solved.easing).toBe(DONOR_GOLDEN.custom?.easing)
    expect(solved.durationMs).toBe(DONOR_GOLDEN.custom?.durationMs)
    // ζ = 0.48 → underdamped, so the curve must overshoot 1 somewhere.
    expect(Math.max(...solved.samples)).toBeGreaterThan(1)
  })

  it('matches the donor on the overdamped branch (ζ > 1, no overshoot)', () => {
    clearSpringCache()
    const solved = springLinear({ stiffness: 120, damping: 60, mass: 1 })
    expect(solved.easing).toBe(DONOR_GOLDEN.overdamped?.easing)
    expect(Math.max(...solved.samples)).toBeLessThanOrEqual(1)
  })

  it('matches the donor on the critically damped branch (ζ = 1)', () => {
    clearSpringCache()
    expect(springLinear({ stiffness: 400, damping: 40, mass: 1 }).easing).toBe(DONOR_GOLDEN.critical?.easing)
  })

  it('matches the donor at a custom sampleCount', () => {
    clearSpringCache()
    const solved = springLinear({ preset: 'bouncy', sampleCount: 12 })
    expect(solved.samples).toHaveLength(12)
    expect(solved.easing).toBe(DONOR_GOLDEN.bouncy12?.easing)
    expect(solved.durationMs).toBe(DONOR_GOLDEN.bouncy12?.durationMs)
  })
})

describe('springLinear — contract', () => {
  it('clamps every knob to the donor ranges', () => {
    clearSpringCache()
    expect(springLinear({ stiffness: 1 }).easing).toBe(springLinear({ stiffness: 20 }).easing)
    expect(springLinear({ damping: 0 }).easing).toBe(springLinear({ damping: 1 }).easing)
    expect(springLinear({ mass: 100 }).easing).toBe(springLinear({ mass: 20 }).easing)
    expect(springLinear({ sampleCount: 2 }).samples).toHaveLength(12)
    expect(springLinear({ sampleCount: 500 }).samples).toHaveLength(96)
  })

  it('solvers settle inside the donor window (80ms–3600ms)', () => {
    for (const preset of SPRING_PRESET_NAMES) {
      const solved = springLinear({ preset })
      expect(solved.durationMs).toBeGreaterThanOrEqual(80)
      expect(solved.durationMs).toBeLessThanOrEqual(3600)
    }
  })

  it('caches identical springs (same object, no re-solve)', () => {
    clearSpringCache()
    const first = springLinear({ preset: 'gentle' })
    const second = springLinear({ preset: 'gentle' })
    expect(second).toBe(first)
    clearSpringCache()
    expect(springLinear({ preset: 'gentle' })).not.toBe(first)
  })

  it('exposes the solved curve for canvas consumers, normalised at both ends', () => {
    clearSpringCache()
    const solved = springLinear({ preset: 'default' })
    expect(solved.solveAt(0)).toBe(0)
    expect(solved.solveAt(-1)).toBe(0)
    expect(solved.solveAt(solved.durationMs / 1000)).toBeCloseTo(1, 2)
  })

  it('freezes its output so a consumer cannot poison the cache', () => {
    clearSpringCache()
    const solved = springLinear({ preset: 'micro' })
    expect(Object.isFrozen(solved)).toBe(true)
    expect(Object.isFrozen(solved.samples)).toBe(true)
  })

  it('recognises exactly the six preset names', () => {
    expect(isSpringPresetName('default')).toBe(true)
    expect(isSpringPresetName('smooth')).toBe(false)
    expect(isSpringPresetName(null)).toBe(false)
  })
})
