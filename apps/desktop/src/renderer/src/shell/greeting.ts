/**
 * The time-of-day half of the new-chat hero's greeting line. The reference Vibe
 * Desktop welcome screen leads with one ("Late night, …"), and the hero pairs it
 * with the existing `heroHeadline` ("What should we build in …?"). PURE: given the
 * hour (0–23) it yields which of the four greetings applies — the same split the
 * reference used, including its "Late night" for the small hours.
 */
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'late-night'

/** Which greeting the given hour (0–23) falls in. Out-of-range hours clamp. */
export function timeOfDay(hour: number): TimeOfDay {
  const h = ((hour % 24) + 24) % 24
  if (h >= 5 && h <= 11) return 'morning'
  if (h >= 12 && h <= 16) return 'afternoon'
  if (h >= 17 && h <= 21) return 'evening'
  return 'late-night'
}

/** The greeting as the hero shows it. "Late night" keeps the reference's exact
 *  wording; the rest are the conventional forms. */
export function greetingLabel(time: TimeOfDay): string {
  switch (time) {
    case 'morning':
      return 'Good morning'
    case 'afternoon':
      return 'Good afternoon'
    case 'evening':
      return 'Good evening'
    case 'late-night':
      return 'Late night'
  }
}

/** The whole greeting for an hour, in one step. */
export function greetingForHour(hour: number): string {
  return greetingLabel(timeOfDay(hour))
}
