import { describe, expect, it } from 'vitest'
import { greetingForHour, greetingLabel, timeOfDay } from './greeting'

describe('timeOfDay', () => {
  it('splits the day into the four reference greetings', () => {
    expect(timeOfDay(5)).toBe('morning')
    expect(timeOfDay(11)).toBe('morning')
    expect(timeOfDay(12)).toBe('afternoon')
    expect(timeOfDay(16)).toBe('afternoon')
    expect(timeOfDay(17)).toBe('evening')
    expect(timeOfDay(21)).toBe('evening')
    expect(timeOfDay(22)).toBe('late-night')
    expect(timeOfDay(0)).toBe('late-night')
    expect(timeOfDay(4)).toBe('late-night')
  })

  it('clamps out-of-range hours instead of throwing', () => {
    expect(timeOfDay(24)).toBe(timeOfDay(0))
    expect(timeOfDay(-1)).toBe(timeOfDay(23))
  })
})

describe('greetingLabel', () => {
  it('uses the reference wording for the small hours', () => {
    expect(greetingLabel('late-night')).toBe('Late night')
  })

  it('uses the conventional forms otherwise', () => {
    expect(greetingLabel('morning')).toBe('Good morning')
    expect(greetingLabel('afternoon')).toBe('Good afternoon')
    expect(greetingLabel('evening')).toBe('Good evening')
  })
})

describe('greetingForHour', () => {
  it('composes the two halves', () => {
    expect(greetingForHour(23)).toBe('Late night')
    expect(greetingForHour(9)).toBe('Good morning')
  })
})
