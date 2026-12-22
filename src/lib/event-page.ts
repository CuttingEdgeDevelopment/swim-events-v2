/**
 * What an event's own page (src/pages/events/[id].astro) shows and how it words it, as plain functions so they
 * are tested on their own (event-page.test.ts). The address is in event-path.ts.
 */
import { rangeText } from '../components/events/format'
import { eventTiming, formatDateRange, hasStarted, type CalendarDate } from './countdown'
import { listLocation, shortLocation } from './locations'
import { toListEvent, type ListEvent } from '../components/events/types'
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

/** What the page needs of an event: the list's fields plus the season of its series. Only these reach the browser. */
export type PageEvent = ListEvent & { seriesSeason?: string | null }

/** The event reduced to what its page shows, without the fields that are empty. */
export function toPageEvent(event: SwimEvent): PageEvent {
  const page: PageEvent = toListEvent(event)
  if (event.seriesSeason) page.seriesSeason = event.seriesSeason
  return page
}

/** The rows of the Details list, in order; rows without a value are left out. */
export function eventFacts(event: PageEvent): { label: string; value: string }[] {
  return [
    { label: 'Course', value: courseLabel(event.course) ?? '' },
    { label: 'Venue', value: event.venue ?? '' },
    { label: 'Hosted by', value: event.host ?? '' },
    { label: 'Governing body', value: federationLabel(event.federation) ?? '' },
    { label: 'Series', value: seriesHeading(event) },
    // with a tickets link the price is on that link (quickLinks), not twice
    { label: 'Price', value: event.ticketsLink ? '' : (event.price ?? '') },
  ].filter((fact) => fact.value)
}

export type QuickLinkItem = {
  icon: 'globe' | 'trophy' | 'ticket'
  label: string
  href: string
  /** The line under the label: the price (tickets only) and where the link goes */
  detail: string
}

/** Where a link goes, for the line under its label: the host without "www.", or '' for an address that isn't one. */
function linkHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/**
 * The links of the Quick links list: the official website, the results and the tickets, those the event has. The
 * results come first once the event has ended. The tickets carry the event's price, which is why Details leaves
 * it out when there is a tickets link (eventFacts).
 */
export function quickLinks(
  event: Pick<ListEvent, 'link' | 'resultsLink' | 'ticketsLink' | 'price'>,
  ended: boolean,
): QuickLinkItem[] {
  const links: QuickLinkItem[] = []
  const add = (icon: QuickLinkItem['icon'], label: string, href: string | null | undefined, price?: string | null) => {
    if (href) links.push({ icon, label, href, detail: [price?.trim(), linkHost(href)].filter(Boolean).join(' · ') })
  }
  add('globe', 'Official website', event.link)
  add('trophy', 'Results', event.resultsLink)
  add('ticket', 'Tickets', event.ticketsLink, event.price)
  return ended ? links.sort((a, b) => Number(b.icon === 'trophy') - Number(a.icon === 'trophy')) : links
}

/**
 * Finds the event of a page in the latest list: its fresh data, `null` when the list no longer has it (it was
 * removed), or `undefined` when the list can't be trusted (empty), which leaves the page as built.
 */
export function latestFor(id: number, latest: SwimEvent[]): PageEvent | null | undefined {
  if (latest.length === 0) return undefined
  const found = latest.find((event) => event.id === id)
  return found ? toPageEvent(found) : null
}

/**
 * The address the page should show when the visitor reached it with another one: a wrong or old name after the
 * number (`/events/17/anything`), or no name at all. `null` when the address is already right. The query and
 * hash are kept by the caller.
 */
export function correctedPath(pathname: string, path: string): string | null {
  const strip = (value: string) => value.replace(/\/+$/, '')
  return strip(pathname) === strip(path) ? null : path
}
