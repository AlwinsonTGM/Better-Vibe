import { describe, expect, it } from 'vitest'
import { isNavKey, nextIndex } from './dropdown-nav'

describe('isNavKey', () => {
  it('consumes exactly the four movement keys', () => {
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) expect(isNavKey(key)).toBe(true)
    for (const key of ['Enter', ' ', 'Escape', 'Tab', 'ArrowLeft', 'a']) expect(isNavKey(key)).toBe(false)
  })
})

describe('nextIndex', () => {
  const COUNT = 5

  it('steps one row and clamps at the ends (no wrap)', () => {
    expect(nextIndex(0, 'ArrowDown', COUNT)).toBe(1)
    expect(nextIndex(3, 'ArrowDown', COUNT)).toBe(4)
    expect(nextIndex(4, 'ArrowDown', COUNT)).toBe(4)
    expect(nextIndex(4, 'ArrowUp', COUNT)).toBe(3)
    expect(nextIndex(1, 'ArrowUp', COUNT)).toBe(0)
    expect(nextIndex(0, 'ArrowUp', COUNT)).toBe(0)
  })

  it('jumps to the ends on Home / End', () => {
    expect(nextIndex(3, 'Home', COUNT)).toBe(0)
    expect(nextIndex(1, 'End', COUNT)).toBe(4)
  })

  it('enters the list from the side the key points at', () => {
    expect(nextIndex(-1, 'ArrowDown', COUNT)).toBe(0)
    expect(nextIndex(-1, 'Home', COUNT)).toBe(0)
    expect(nextIndex(-1, 'ArrowUp', COUNT)).toBe(4)
    expect(nextIndex(-1, 'End', COUNT)).toBe(4)
  })

  it('stays inside a list that shrank under the cursor', () => {
    expect(nextIndex(9, 'ArrowDown', 3)).toBe(2)
    expect(nextIndex(9, 'ArrowUp', 3)).toBe(1)
  })

  it('reports no cursor for an empty list', () => {
    expect(nextIndex(0, 'ArrowDown', 0)).toBe(-1)
    expect(nextIndex(-1, 'End', 0)).toBe(-1)
  })

  it('ignores a key it does not consume', () => {
    expect(nextIndex(2, 'Escape', COUNT)).toBe(2)
  })
})
