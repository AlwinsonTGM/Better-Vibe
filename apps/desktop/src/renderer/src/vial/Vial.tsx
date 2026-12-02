import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { useEffectiveMotionTier } from '../motion'
import { usePalette } from '../theme/prism-theme'
import { useResolvedTheme } from '../shell/resolved-theme-store'
import type { ContextUsage } from '../conversation/reducer'
import { mountPhysicalWaterVial } from './vial-core.js'
import type { VialAccentTone, WaterVialHandle, VialHostState } from './vial-core.js'
import { VIAL_UNAVAILABLE_CAPTION, VIAL_UNAVAILABLE_HINT, VialUnavailable } from './vial-frame'
import {
  VIAL_FIRST_MOUNT,
  mountVialSurface,
  readSurfaceEvidence,
  retryVialMount,
  settleVialMount,
  vialCanvasKey,
  type VialMountState,
} from './vial-surface'
import {
  VIAL_MODEL_MAX_HINT,
  deriveVialReading,
  vialAccentTone,
  vialAgitation,
  vialLabel,
  vialSummary,
  type VialReading,
} from './vial-state'

/**
 * The context vial: Obsidian Prism's shallow-water tube, mounted above the composer (T2).
 *
 * The glass, the water and the tilt pendulum are the vendored donor core (`./vial-core.js`);
 * this component is the host. It owns the three things the core refuses to own — a canvas, a
 * `requestAnimationFrame` loop that stops once the surface settles, and the session numbers
 * the water level means.
 *
 * `reduceMotion` swaps the simulation for a static, snapped fill; WebGL2 is optional (the
 * core's canvas2d path renders the same tube).
 *
 * ## When there is no surface at all (B1)
 *
 * The core degrades silently: no WebGL2 -> canvas2d, and no canvas2d either -> a handle that
 * draws nothing while still reporting `rendererMode: '2d'`. What the user saw was the leftover
 * element: an unpainted white 60x137 box. So mount is classified (`./vial-surface.ts`) before
 * the loop starts, and an unusable surface swaps the canvas — permanently — for the etched
 * glass placeholder in `./vial-frame.tsx`, with `data-vial-renderer="unavailable"` for e2e.
 *
 * "Permanently" was the half of B1 that P2 (#22) fixes: a WebGL context lost MID-SESSION left
 * the vial unavailable for the rest of the session with no way back but a reload. The
 * classification is still one-shot per attempt — nothing re-probes the GPU behind the user's
 * back — but the placeholder now carries an explicit retry control, whose only job is
 * `retryVialMount`: one attempt forward, a fresh canvas node, classification again, and the
 * same honest state if this machine still has nothing to draw with.
 */

/** Native design box of the donor's drawing, in CSS px. The geometry is hardcoded to it. */
const VIAL_DESIGN_WIDTH = 96
const VIAL_DESIGN_HEIGHT = 220
/** Below this display width the etched 9px ruler numerals are illegible, so they are dropped. */
const VIAL_LABEL_MIN_WIDTH = 72
/** Default display width: a slim tube that does not crowd the composer. */
const VIAL_DEFAULT_WIDTH = 60
/**
 * Debug switch for the canvas2d fallback (also what the e2e run flips): set to `2d` in
 * `localStorage` and reload to render the fallback on a machine whose GPU is fine.
 */
export const VIAL_RENDERER_STORAGE_KEY = 'better-vibe:vial-renderer'

function forcedRenderer(): '2d' | undefined {
  try {
    return window.localStorage.getItem(VIAL_RENDERER_STORAGE_KEY) === '2d' ? '2d' : undefined
  } catch {
    return undefined
  }
}

export function Vial({
  usage,
  streaming,
  fallbackContextWindow = null,
  width = VIAL_DEFAULT_WIDTH,
}: {
  usage: ContextUsage | null
  /** A turn is in flight — the water is agitated and the pendant drips. */
  streaming: boolean
  /** The active model's configured `max_context_length`: fallback denominator, and the cap. */
  fallbackContextWindow?: number | null
  width?: number
}): JSX.Element {
  // The motion layer's guard, not the raw media query (V7): `off` in Settings has to
  // freeze the water exactly as the OS setting does, and `data-ignore-reduced-motion`
  // has to be honoured here like everywhere else. One owner for the veto.
  const reduceMotion = useEffectiveMotionTier() === 'off'
  const dark = useResolvedTheme() === 'dark'
  // The liquid's accent follows the palette FAMILY (#16 item 4) — a hardcoded cobalt tube
  // sat inside titanium's steel-indigo quadrant as a saturated slug. `vial-state.ts` owns
  // the family → donor-tone mapping; this component only has to keep it live.
  const palette = usePalette()
  const tone = vialAccentTone(palette)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const vialRef = useRef<WaterVialHandle | null>(null)
  const startLoopRef = useRef<(() => void) | null>(null)
  /**
   * The one-shot classification, as state (B1 + P2): `surface` is `null` while an attempt
   * mounts, and `unavailable` is sticky until the user's retry resets it.
   */
  const [mount, setMount] = useState<VialMountState>(VIAL_FIRST_MOUNT)
  const mountAttempt = mount.attempt

  const reading = useMemo(
    () => deriveVialReading({ usage, streaming, fallbackContextWindow }),
    [usage, streaming, fallbackContextWindow],
  )

  // The core reads this from inside its own frame, so it must be the latest committed
  // render's values (assigned after commit, never during render).
  const liveRef = useRef<{ reading: VialReading; dark: boolean; tone: VialAccentTone }>({
    reading,
    dark,
    tone,
  })
  useEffect(() => {
    liveRef.current = { reading, dark, tone }
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const attempt = mountVialSurface(
      () =>
        mountPhysicalWaterVial(canvas, {
          renderer: forcedRenderer(),
          reduceMotion,
          showScaleLabels: width >= VIAL_LABEL_MIN_WIDTH,
          getState: (): VialHostState => {
            const { reading: current, dark: isDark, tone: accentTone } = liveRef.current
            return {
              isDark,
              accentTone,
              camp: 'gemini',
              critical: current.fill >= 0.9,
              fill: current.fill,
              maxTokens: current.contextWindow ?? 0,
              streaming: current.streaming,
            }
          },
        }),
      (mounted) => readSurfaceEvidence(canvas, mounted.getDebugState().rendererMode),
    )
    setMount((previous) => settleVialMount(previous, attempt))

    // No usable surface: release the handle and let the next render replace the canvas with
    // the placeholder. Nothing is left on screen for a GPU-less machine to paint white.
    const handle = attempt.handle
    if (attempt.surface === 'unavailable' || handle === null) {
      handle?.dispose()
      return
    }

    vialRef.current = handle
    let raf = 0
    let last = 0
    let running = false
    const frame = (now: number): void => {
      const dt = last === 0 ? 0.016 : (now - last) / 1000
      last = now
      handle.step(dt)
      // A settled surface stops the loop; every activity path calls `start()` again.
      if (handle.isSettled()) {
        running = false
        last = 0
        raf = 0
        return
      }
      raf = requestAnimationFrame(frame)
    }
    const start = (): void => {
      if (running) return
      running = true
      last = 0
      raf = requestAnimationFrame(frame)
    }
    startLoopRef.current = start
    start()

    return () => {
      if (raf !== 0) cancelAnimationFrame(raf)
      startLoopRef.current = null
      vialRef.current = null
      handle.dispose()
    }
  }, [reduceMotion, width, mountAttempt])

  useEffect(() => {
    vialRef.current?.setTheme(dark)
    startLoopRef.current?.()
  }, [dark])

  // A palette switch retints the liquid (#16 item 4). The core reads the tone per frame, but
  // a SETTLED surface has stopped its loop, so the tone change has to wake it or the tube
  // keeps the previous family's tint until something else disturbs it.
  useEffect(() => {
    startLoopRef.current?.()
  }, [tone])

  // Activity -> splash. The comparison runs against the PREVIOUS committed reading, so the
  // impulse is a function of the transition, not of a re-render.
  const previousActivityRef = useRef({ tokens: reading.tokens, streaming: reading.streaming })
  const lastAgitateRef = useRef(0)
  useEffect(() => {
    const previous = previousActivityRef.current
    const next = { tokens: reading.tokens, streaming: reading.streaming }
    const now = Date.now()
    const impulse = vialAgitation(previous, next, {
      sinceLastMs: now - lastAgitateRef.current,
      reduceMotion,
    })
    previousActivityRef.current = next
    if (impulse <= 0) return
    lastAgitateRef.current = now
    vialRef.current?.agitate(impulse)
    startLoopRef.current?.()
  }, [reading.tokens, reading.streaming, reduceMotion])

  const label = vialLabel(reading)
  const height = Math.round((width * VIAL_DESIGN_HEIGHT) / VIAL_DESIGN_WIDTH)
  const unavailable = mount.surface === 'unavailable'
  // The retry reset seam (P2/#22): one attempt forward puts `surface` back to `null`, which
  // re-keys the canvas (a fresh node) and re-runs the mount effect — classification and all.
  const retry = useCallback(() => setMount(retryVialMount), [])

  return (
    <div
      className="flex items-center gap-3"
      data-vial
      data-vial-renderer={mount.surface ?? undefined}
      data-vial-attempt={mount.attempt}
      data-vial-fill={reading.fill.toFixed(3)}
      data-vial-window-source={label.windowSource}
    >
      {unavailable ? (
        <VialUnavailable width={width} height={height} reason={mount.failure} onRetry={retry} />
      ) : (
        /* The core owns this canvas' backing store (it sizes it by DPR); we only set the
           display box, so the tube scales without losing its 96:220 geometry.
           Keyed on the mount effect's OWN inputs (`reduceMotion`, `width`, the attempt):
           that effect re-runs whenever any changes, and re-mounting the core onto a canvas
           that already owns a context fails (a shader error, then B1's permanent
           `unavailable` state) — so every re-run gets a FRESH node. Keying on the veto
           alone fixed the reduced-motion toggle (which used to kill the vial for the
           rest of the session, exactly backwards for the user who needs it) and left the
           same trap on a width change, which a resize reaches. The attempt joins them for
           P2's retry, which is the same trap on the same node. */
        <canvas
          key={vialCanvasKey(mount, { reduceMotion, width })}
          ref={canvasRef}
          className="block shrink-0"
          style={{ width, height }}
          role="img"
          aria-label={vialSummary(reading)}
        />
      )}
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
        <span className="uppercase tracking-[0.09em]">context</span>
        <span className="font-mono tabular-nums text-foreground">{label.tokens}</span>
        <span
          className="font-mono tabular-nums"
          title={label.windowSource === 'model-max' ? VIAL_MODEL_MAX_HINT : undefined}
        >
          / {label.window}
        </span>
        {label.percent !== null && <span className="font-mono tabular-nums">{label.percent}</span>}
        {label.streaming && <span className="uppercase tracking-[0.09em]">streaming</span>}
        {unavailable && (
          <span className="uppercase tracking-[0.09em]" title={VIAL_UNAVAILABLE_HINT}>
            {VIAL_UNAVAILABLE_CAPTION}
          </span>
        )}
      </div>
    </div>
  )
}
