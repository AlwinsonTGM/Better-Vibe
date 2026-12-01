import { describe, it, expect } from 'vitest'
import {
  chromePlatformOf,
  handlesBarDoubleClick,
  isInteractiveChromeTarget,
  showsWindowControls,
} from './chrome-drag'

/**
 * The frameless window's per-platform rules (v2, V1). The load-bearing one is the
 * Windows double-click: a drag region is a caption to Windows, which maximizes on a
 * caption double-click by itself — so the bar must NOT also do it there, or a
 * double-click would toggle twice and land back where it started.
 */

const WINDOWS_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const MAC_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const LINUX_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

describe('chromePlatformOf', () => {
  it('recognises the three platforms the bar behaves differently on', () => {
    expect(chromePlatformOf(WINDOWS_UA)).toBe('windows')
    expect(chromePlatformOf(MAC_UA)).toBe('mac')
    expect(chromePlatformOf(LINUX_UA)).toBe('other')
  })
})

describe('handlesBarDoubleClick', () => {
  it('leaves Windows alone — the OS maximizes a caption double-click natively', () => {
    expect(handlesBarDoubleClick('windows')).toBe(false)
  })

  it('handles the double-click where no OS does it for us', () => {
    expect(handlesBarDoubleClick('other')).toBe(true)
    expect(handlesBarDoubleClick('mac')).toBe(true)
  })
})

describe('showsWindowControls', () => {
  it('hides our controls on macOS, which keeps the native traffic lights', () => {
    expect(showsWindowControls('mac')).toBe(false)
  })

  it('draws min/max/close everywhere else', () => {
    expect(showsWindowControls('windows')).toBe(true)
    expect(showsWindowControls('other')).toBe(true)
  })
})

describe('isInteractiveChromeTarget', () => {
  /** The single DOM capability this needs: `closest`, which jsdom-free tests can fake. */
  function target(match: string | null): EventTarget {
    return { closest: () => (match ? ({} as Element) : null) } as unknown as EventTarget
  }

  it('treats a control inside the no-drag opt-out as its own target', () => {
    expect(isInteractiveChromeTarget(target('[data-no-drag]'))).toBe(true)
  })

  it('treats bare bar background as the window drag region', () => {
    expect(isInteractiveChromeTarget(target(null))).toBe(false)
  })

  it('survives a null / non-element target (a synthetic event)', () => {
    expect(isInteractiveChromeTarget(null)).toBe(false)
    expect(isInteractiveChromeTarget({} as EventTarget)).toBe(false)
  })
})
