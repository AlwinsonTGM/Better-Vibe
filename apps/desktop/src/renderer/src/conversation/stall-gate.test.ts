import { describe, expect, it } from 'vitest'
import { STALL_POLL_MS, STALL_THRESHOLD_MS, isStalledTurn } from './stall-gate'

/**
 * The stall gate (#16 item 2). The regression it prevents is the chip nagging during a
 * healthy stream, so the assertions are about the two sides of the threshold and about a
 * closed turn never opening it.
 */
describe('isStalledTurn', () => {
  it('opens only after the threshold of silence, not at it', () => {
    expect(isStalledTurn(true, 0)).toBe(false)
    expect(isStalledTurn(true, 1000)).toBe(false)
    expect(isStalledTurn(true, STALL_THRESHOLD_MS - 1)).toBe(false)
    expect(isStalledTurn(true, STALL_THRESHOLD_MS)).toBe(true)
    expect(isStalledTurn(true, 60_000)).toBe(true)
  })

  it('keys the threshold to the 6s the ticket asks for', () => {
    expect(STALL_THRESHOLD_MS).toBe(6000)
    // The poll has to be frequent enough that the chip is never more than a beat late.
    expect(STALL_POLL_MS).toBeLessThanOrEqual(1000)
  })

  it('never opens for a turn that is not running', () => {
    expect(isStalledTurn(false, STALL_THRESHOLD_MS)).toBe(false)
    expect(isStalledTurn(false, Number.MAX_SAFE_INTEGER)).toBe(false)
  })

  it('treats a missing or backwards clock reading as no stall', () => {
    expect(isStalledTurn(true, -1)).toBe(false)
    expect(isStalledTurn(true, Number.NaN)).toBe(false)
    expect(isStalledTurn(true, Number.POSITIVE_INFINITY)).toBe(false)
  })

  it('takes an explicit threshold (the seam the component leaves open)', () => {
    expect(isStalledTurn(true, 900, 1000)).toBe(false)
    expect(isStalledTurn(true, 1000, 1000)).toBe(true)
  })
})
