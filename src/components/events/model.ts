/**
 * What the event list shows for a set of events, filters and day: the lists, the chips and their
 * counts. Plain functions without Preact, so they are tested on their own (model.test.ts).
 */
import { eventTiming, hasStarted, type CalendarDate } from '../../lib/countdown'
import {
  eventCountries,
  eventSeries,
  eventYears,
  matchesFilters,
  NO_FILTERS,
  periodRange,
  type EventFilters,
} from '../../lib/filters'
import { rangeText } from './format'
import { COUNTRIES } from '../../lib/countries'
import type { ListEvent } from './types'

export type Tab = 'upcoming' | 'past' | 'favourites'

/** Chips beyond this many hide behind "More countries" on small screens. */
export const VISIBLE_CHIPS = 8

export type Lists = {
  /** Events that match the filters. */
  shown: ListEvent[]
  /** Running, or starting today and already under way (its start time, 09:00 when unknown, has passed). */
  live: ListEvent[]
  upcoming: ListEvent[]
  /** Most recently finished first. */
  past: ListEvent[]
}

export const kindOf = (event: ListEvent, today: CalendarDate) => eventTiming(event.dateStart, event.dateEnd, today).kind

export function deriveLists(events: ListEvent[], filters: EventFilters, today: CalendarDate, now: Date = new Date()): Lists {
  const shown = events.filter((event) => matchesFilters(event, filters, today))
  // An event that starts today waits in "Next up" until its start time has passed, then counts as happening now
  const underWay = (event: ListEvent) => {
    const kind = kindOf(event, today)
    return kind === 'ongoing' || (kind === 'today' && hasStarted(event.startTime, now))
  }
  const waiting = (event: ListEvent) => kindOf(event, today) === 'today' && !hasStarted(event.startTime, now)
  return {
    shown,
    live: shown.filter(underWay),
    upcoming: shown.filter((event) => kindOf(event, today) === 'upcoming' || waiting(event)),
    past: shown.filter((event) => kindOf(event, today) === 'past').reverse(),
  }
}

/**
 * The blue cards above the lists: every running event under "Happening now", else the upcoming events that
 * start on the nearest day under "Next up", else none. `upcoming` is what stays in the Upcoming list, so no event is shown twice.
 */
export function splitFeatured(lists: Pick<Lists, 'live' | 'upcoming'>) {
  if (lists.live.length > 0) return { kind: 'live' as const, featured: lists.live, upcoming: lists.upcoming }
  const [next] = lists.upcoming
  if (!next) return { kind: null, featured: [] as ListEvent[], upcoming: lists.upcoming }
  // every event that starts on the same day as the nearest one, not the days after it
  const day = next.dateStart.slice(0, 10)
  const sameDay = (event: ListEvent) => event.dateStart.slice(0, 10) === day
  return {
    kind: 'next' as const,
    featured: lists.upcoming.filter(sameDay),
    upcoming: lists.upcoming.filter((event) => !sameDay(event)),
  }
}

/**
 * What to tell someone whose filters left the Upcoming list empty because their match is already in the blue
 * card above ("Next up" or "Happening now"), or null when that isn't the case.
 */
export function shownAbove(
  filtered: boolean,
  upcomingCount: number,
  kind: 'live' | 'next' | null,
  featured: Pick<ListEvent, 'name'>[],
): { text: string; action: string } | null {
  if (!filtered || upcomingCount > 0 || kind === null || featured.length === 0) return null
  const [first] = featured
  if (kind === 'next') {
    return featured.length === 1
      ? { text: `The only upcoming match is shown above as Next up: ${first.name}.`, action: 'Show it' }
      : { text: `The ${featured.length} upcoming matches are shown above as Next up.`, action: 'Show them' }
  }
  if (featured.length === 1) {
    return { text: `The only match is happening now and shown above: ${first.name}.`, action: 'Show it' }
  }
  return { text: `The ${featured.length} matches are happening now and shown above.`, action: 'Show them' }
}

/**
 * The country chips for the open tab. They count events that match the other filters, so picking a
 * country never hides another. Selected countries stay, even with no events left, so they can be unticked.
 */
export function countryChips(events: ListEvent[], filters: EventFilters, today: CalendarDate, tab: Tab) {
  const unlessCountry = events.filter((event) => matchesFilters(event, { ...filters, countries: [] }, today))
  // the Favourites tab is given the favourites alone, and lists past ones too
  const inTab =
    tab === 'favourites'
      ? unlessCountry
      : unlessCountry.filter((event) => (kindOf(event, today) === 'past') === (tab === 'past'))
  const countries = eventCountries(inTab)
  for (const code of filters.countries) {
    if (!countries.some((country) => country.code === code)) {
      countries.push({ code, country: COUNTRIES[code]?.name ?? code, count: 0 })
    }
  }
  return countries
}

/**
 * The series for the dropdown: those with running or upcoming events, ignoring the series filter itself.
 * A series picked in a shared link stays in the list, so it can be changed.
 */
export function seriesNames(events: ListEvent[], filters: EventFilters, today: CalendarDate): string[] {
  const unlessSeries = events.filter((event) => matchesFilters(event, { ...filters, series: '' }, today))
  const names = eventSeries(unlessSeries.filter((event) => kindOf(event, today) !== 'past'))
  if (filters.series && !names.includes(filters.series)) names.push(filters.series)
  return names
}

/**
 * The year chips for the Past tab, newest first. A picked year stays even when the other filters leave it
 * empty. `selected` is the year to list: the picked one, else the most recent, else all.
 */
export function yearChips(past: ListEvent[], pastYear: string) {
  const years = eventYears(past)
  if (pastYear && pastYear !== 'all' && !years.some((entry) => entry.year === pastYear)) {
    years.push({ year: pastYear, count: 0 })
    years.sort((a, b) => b.year.localeCompare(a.year))
  }
  return { years, selected: pastYear || years[0]?.year || 'all' }
}

/** The wording of the time periods: in the "When" select and on the filter chips. */
export const PERIOD_LABELS = { '7d': 'Next 7 days', '30d': 'Next 30 days', '3m': 'Next 3 months' } as const

/** One filter that is on, as a chip that takes it off again. */
export type ActiveFilter = {
  key: string
  label: string
  /** Set on a country, so the chip can show its flag. */
  countryCode?: string
  /** The filters without this one. */
  remove: (filters: EventFilters) => EventFilters
}

/**
 * The filters that are on, one entry each (a country per entry), for the chips on small screens.
 * "Choose dates" is worded as the range it covers.
 */
export function activeFilters(filters: EventFilters, today: CalendarDate): ActiveFilter[] {
  const active: ActiveFilter[] = []
  for (const term of filters.terms) {
    active.push({
      key: `term-${term}`,
      label: term,
      remove: (f) => ({ ...f, terms: f.terms.filter((item) => item !== term) }),
    })
  }
  if (filters.period && filters.period !== 'custom') {
    active.push({
      key: 'period',
      label: PERIOD_LABELS[filters.period],
      remove: (f) => ({ ...f, period: '', from: '', to: '' }),
    })
  } else if (filters.period === 'custom') {
    const { from, to } = periodRange(filters, today)
    const label =
      from && to ? rangeText(from, to) : from ? `From ${rangeText(from, from)}` : to ? `Until ${rangeText(to, to)}` : ''
    if (label) active.push({ key: 'period', label, remove: (f) => ({ ...f, period: '', from: '', to: '' }) })
  }
  for (const code of filters.countries) {
    active.push({
      key: `country-${code}`,
      label: COUNTRIES[code]?.name ?? code,
      countryCode: code,
      remove: (f) => ({ ...f, countries: f.countries.filter((item) => item !== code) }),
    })
  }
  if (filters.series) {
    active.push({ key: 'series', label: filters.series, remove: (f) => ({ ...f, series: '' }) })
  }
  return active
}

/** Past events per page: fewer on small screens, where each takes more room. All of them before the browser knows. */
export const pastPageSize = (ready: boolean, wide: boolean) => (!ready ? Infinity : wide ? 20 : 10)

export const startYear = (event: ListEvent) => event.dateStart.slice(0, 4)

/**
 * What a shared link (#event-123) needs shown: no filter hiding the event, its tab, and for a past event its
 * year and the page of past events it is on.
 */
export function revealView(
  events: ListEvent[],
  id: number,
  filters: EventFilters,
  today: CalendarDate,
  pageSize: number,
): { event: ListEvent; clearFilters: boolean; tab: Tab; pastYear: string; pastPages: number } | null {
  const event = events.find((item) => item.id === id)
  if (!event) return null
  const clearFilters = !matchesFilters(event, filters, today)
  if (kindOf(event, today) !== 'past') return { event, clearFilters, tab: 'upcoming', pastYear: '', pastPages: 1 }

  const past = deriveLists(events, clearFilters ? NO_FILTERS : filters, today).past
  const year = startYear(event)
  const index = past.filter((item) => startYear(item) === year).indexOf(event)
  return {
    event,
    clearFilters,
    tab: 'past',
    // the newest year is where the tab opens, so it needs nothing in the URL
    pastYear: year === eventYears(past)[0]?.year ? '' : year,
    pastPages: Math.floor(index / pageSize) + 1,
  }
}
