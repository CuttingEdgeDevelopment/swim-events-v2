/**
 * What an event's own page (src/pages/events/[id].astro) shows and how it words it, as plain functions so they
 * are tested on their own (event-page.test.ts). The address is in event-path.ts.
 */
import { rangeText } from '../components/events/format'
import { eventTiming, formatDateRange, hasStarted, type CalendarDate } from './countdown'
import { listLocation, shortLocation } from './locations'
import type { SwimEvent } from './supabase'

const COURSE_LABELS: Record<string, string> = {
  SCM: 'Short course (25 m)',
  LCM: 'Long course (50 m)',
  SCY: 'Short course yards (25 yd)',
  OW: 'Open water',
}

/** "Long course (50 m)" for LCM; a code this list doesn't know is shown as stored. */
export function courseLabel(course: string | null | undefined): string | null {
  return course ? (COURSE_LABELS[course] ?? course) : null
}

/** The governing body in full with its abbreviation: "World Aquatics (WA)". */
export function federationLabel(federation: SwimEvent['federation']): string | null {
  if (!federation) return null
  return federation.name === federation.abbreviation
    ? federation.name
    : `${federation.name} (${federation.abbreviation})`
}

/** The pill above the name, or null while an event is further away than tomorrow. */
export type PageStatus = 'tomorrow' | 'today' | 'ongoing' | 'ended' | null

export const STATUS_TEXT = { tomorrow: 'Tomorrow', today: 'Starts today', ongoing: 'Ongoing', ended: 'Ended' } as const

/** An event that starts today is "Ongoing" once its start time (09:00 when unknown) has passed, as on the cards. */
export function pageStatus(
  event: Pick<SwimEvent, 'dateStart' | 'dateEnd' | 'startTime'>,
  today: CalendarDate,
  now: Date = new Date(),
): PageStatus {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  switch (timing.kind) {
    case 'past':
      return 'ended'
    case 'ongoing':
      return 'ongoing'
    case 'today':
      return hasStarted(event.startTime, now) ? 'ongoing' : 'today'
    default:
      return timing.daysToGo === 1 ? 'tomorrow' : null
  }
}

/** The season of an event, trimmed; empty when none is set. */
const seasonOf = (event: Pick<SwimEvent, 'seriesSeason'>): string => event.seriesSeason?.trim() ?? ''

/**
 * The other events of the same series and the same season, in date order; none for an event without a series.
 * Events without a season belong together (one list for the whole series, as before the season existed): a
 * season such as 2025/26 runs over New Year, so the calendar year would split it.
 */
export function relatedEvents<T extends Pick<SwimEvent, 'id' | 'dateStart' | 'series' | 'seriesSeason'>>(
  event: T,
  all: T[],
): T[] {
  const name = event.series?.name
  if (!name) return []
  return all
    .filter((other) => other.id !== event.id && other.series?.name === name && seasonOf(other) === seasonOf(event))
    .sort((a, b) => a.dateStart.localeCompare(b.dateStart) || a.id - b.id)
}

/** "World Cup 2025/26": the series with its season, when the event has one; the heading of the series list. */
export function seriesHeading(event: Pick<SwimEvent, 'series' | 'seriesSeason'>): string {
  const name = event.series?.name ?? ''
  const season = event.seriesSeason?.trim()
  return season && !name.includes(season) ? `${name} ${season}` : name
}

/** "22 Nov 2026", the last day of an event, for "Ended 22 Nov 2026". */
export function endedDate(event: Pick<SwimEvent, 'dateEnd'>): string {
  return formatDateRange(event.dateEnd, event.dateEnd).end
}

/** "Fri 15 – Sun 17 Jan 2027", with weekdays, for the series list. */
export function weekdayRange(event: Pick<SwimEvent, 'dateStart' | 'dateEnd'>): string {
  const range = formatDateRange(event.dateStart, event.dateEnd, { weekdays: true })
  return range.start ? `${range.start} – ${range.end}` : range.end
}

/** The title of the page: "World Cup Stop 1, Budapest (HUN), 18–20 Dec 2026". */
export function pageTitle(
  event: Pick<SwimEvent, 'name' | 'city' | 'country' | 'location' | 'dateStart' | 'dateEnd'>,
): string {
  return [event.name.replace(/\s+/g, ' ').trim(), shortLocation(event), rangeText(event.dateStart, event.dateEnd)]
    .filter(Boolean)
    .join(', ')
}

/** The description for search results and shared links. */
export function pageDescription(
  event: Pick<SwimEvent, 'name' | 'city' | 'country' | 'location' | 'dateStart' | 'dateEnd'>,
): string {
  const place = listLocation(event)
  const name = event.name.replace(/\s+/g, ' ').trim()
  const where = place ? ` in ${place}` : ''
  return `${name}${where}, ${rangeText(event.dateStart, event.dateEnd)}. Dates, course, venue, links and a live countdown, with Add to calendar and Share.`
}
