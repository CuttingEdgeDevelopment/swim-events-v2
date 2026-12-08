/**
 * What the event list shows for a set of events, filters and day: the lists, the chips and their
 * counts. Plain functions without Preact, so they are tested on their own (model.test.ts).
 */
import { eventTiming, type CalendarDate } from '../../lib/countdown'
import {
  eventCountries,
  eventSeries,
  eventYears,
  hasFilters,
  matchesFilters,
  NO_FILTERS,
  periodRange,
  type EventFilters,
} from '../../lib/filters'
import { rangeText } from './format'
import { COUNTRIES } from '../../lib/countries'
import type { ListEvent } from './types'

export type Tab = 'upcoming' | 'past'

/** Chips beyond this many hide behind "More countries" on small screens. */
export const VISIBLE_CHIPS = 8

export type Lists = {
  /** Events that match the filters. */
  shown: ListEvent[]
  /** Running or starting today. */
  live: ListEvent[]
  upcoming: ListEvent[]
  /** Most recently finished first. */
  past: ListEvent[]
}

export const kindOf = (event: ListEvent, today: CalendarDate) => eventTiming(event.dateStart, event.dateEnd, today).kind

export function deriveLists(events: ListEvent[], filters: EventFilters, today: CalendarDate): Lists {
  const shown = events.filter((event) => matchesFilters(event, filters, today))
  return {
    shown,
    live: shown.filter((event) => ['ongoing', 'today'].includes(kindOf(event, today))),
    upcoming: shown.filter((event) => kindOf(event, today) === 'upcoming'),
    past: shown.filter((event) => kindOf(event, today) === 'past').reverse(),
  }
}

/**
 * The blue cards above the lists: every running event under "Happening now", else the nearest upcoming
 * event under "Next up", else none. `upcoming` is what stays in the Upcoming list, so no event is shown twice.
 */
export function splitFeatured(lists: Pick<Lists, 'live' | 'upcoming'>) {
  if (lists.live.length > 0) return { kind: 'live' as const, featured: lists.live, upcoming: lists.upcoming }
  const [next, ...rest] = lists.upcoming
  if (!next) return { kind: null, featured: [] as ListEvent[], upcoming: lists.upcoming }
  return { kind: 'next' as const, featured: [next], upcoming: rest }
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
  if (kind === 'next')
    return { text: `The only upcoming match is shown above as Next up: ${first.name}.`, action: 'Show it' }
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
  const inTab = unlessCountry.filter((event) => (kindOf(event, today) === 'past') === (tab === 'past'))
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

/** "Showing 6 of 95 events · 20 Oct – 19 Jan 2027 · Switzerland", empty while no filter is set. */
export function filterSummary(shownCount: number, total: number, filters: EventFilters, today: CalendarDate): string {
  if (!hasFilters(filters)) return ''
  const { from, to } = periodRange(filters, today)
  const period =
    from && to
      ? ` · ${rangeText(from, to)}`
      : from
        ? ` · from ${rangeText(from, from)}`
        : to
          ? ` · until ${rangeText(to, to)}`
          : ''
  const countries = filters.countries.map((code) => COUNTRIES[code]?.name ?? code).join(', ')
  return `Showing ${shownCount} of ${total} events${period}${countries ? ` · ${countries}` : ''}${filters.series ? ` · ${filters.series}` : ''}`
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
  if (filters.query.trim()) {
    active.push({ key: 'query', label: `Search: ${filters.query.trim()}`, remove: (f) => ({ ...f, query: '' }) })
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
