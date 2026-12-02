import { describe, expect, it } from 'vitest'
import { updateReadyParts } from './app-update-view'
import type { AppUpdateStatusEvent } from '../../../shared/ipc'

describe('updateReadyParts', () => {
  it('renders nothing for every non-ready phase — the affordance is passive', () => {
    for (const phase of ['idle', 'checking', 'downloading', 'error'] as const) {
      const status: AppUpdateStatusEvent = { phase, version: '0.2.0', error: null }
      expect(updateReadyParts(status)).toBeNull()
    }
  })

  it('names the downloaded Release in the action line', () => {
    expect(updateReadyParts({ phase: 'ready', version: '0.2.0', error: null })).toEqual({
      eyebrow: 'Update ready',
      detail: 'Restart to v0.2.0',
    })
  })

  it('falls back to a plain action when the feed carried no version', () => {
    expect(updateReadyParts({ phase: 'ready', version: null, error: null })).toEqual({
      eyebrow: 'Update ready',
      detail: 'Restart to apply',
    })
  })
})
