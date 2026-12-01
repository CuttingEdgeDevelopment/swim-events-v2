/**
 * The words around the countdowns, in one place. Used by src/scripts/events.ts and
 * src/scripts/embed.ts, and passed as data to the early inline script in src/pages/index.astro,
 * which fills the countdowns before the first paint. Change the wording here and all three follow.
 */
export const COUNTDOWN_TEXT = {
  dayToGo: 'day to go',
  daysToGo: 'days to go',
  tomorrow: 'Tomorrow',
  finishedYesterday: 'Finished yesterday',
  /** `{days}` is replaced by the number. */
  finishedDaysAgo: 'Finished {days} days ago',
  /** Read out by screen readers for "2 / 5 days" on a running event. */
  dayOfTotal: 'Day {day} of {total}',
  /** "Monday" in "Happy Monday · 30 November 2026" */
  weekday: { locale: 'en-US', options: { weekday: 'long' } },
  /** "30 November 2026", day-month-year as in the design */
  date: { locale: 'en-GB', options: { day: 'numeric', month: 'long', year: 'numeric' } },
} as const

/** "day to go" or "days to go", after the number. */
export const unitText = (days: number): string => (days === 1 ? COUNTDOWN_TEXT.dayToGo : COUNTDOWN_TEXT.daysToGo)

/** "Finished yesterday" or "Finished 3 days ago". */
export const finishedText = (days: number): string =>
  days === 1 ? COUNTDOWN_TEXT.finishedYesterday : COUNTDOWN_TEXT.finishedDaysAgo.replace('{days}', String(days))

/** "Day 2 of 5", for screen readers. */
export const progressText = (day: number, total: number): string =>
  COUNTDOWN_TEXT.dayOfTotal.replace('{day}', String(day)).replace('{total}', String(total))
