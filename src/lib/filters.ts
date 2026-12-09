import { isoDate, parseCalendarDate, type CalendarDate } from './countdown'
import { COUNTRIES, countryCode } from './countries'
import { parseLocation } from './locations'
import type { SwimEvent } from './supabase'

/** Switzerland, always the first country chip. */
const HOME_COUNTRY = 'SUI'

/** The time periods in the "When" select; "custom" uses the From and To dates. */
export const PERIODS = ['', '7d', '30d', '3m', 'custom'] as const
export type Period = (typeof PERIODS)[number]

/**
 * The filters above the event lists. `from` and `to` are `YYYY-MM-DD` (or empty for an
 * open end) and only count when `period` is "custom". `countries` holds IOC codes; an
 * event matches when it's in any of them.
 */
export type EventFilters = {
  /** What is typed in the search field right now; Enter turns it into a term. */
  query: string
  /** The search terms that were added with Enter, shown as chips. An event matches when it fits any of them. */
  terms: string[]
  period: Period
  from: string
  to: string
  countries: string[]
  /** The name of one series, e.g. "World Cup 2026"; empty for all series. */
  series: string
}

export const NO_FILTERS: EventFilters = {
  query: '',
  terms: [],
  period: '',
  from: '',
  to: '',
  countries: [],
  series: '',
}

export function hasFilters({ query, terms, period, countries, series }: EventFilters): boolean {
  return query.trim() !== '' || terms.length > 0 || period !== '' || countries.length > 0 || series !== ''
}

/** Lower case without accents, so "zurich" finds "Zürich" and "munchen" finds "München". */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** Every word of one search term has to appear in the name, city or country. */
function matchesTerm(haystack: string, term: string): boolean {
  return normalize(term)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word))
}

/** The terms and what is being typed; an event matches when it fits any of them, and all if there are none. */
function matchesQuery(event: SwimEvent, { query, terms }: EventFilters): boolean {
  const all = [...terms, query].filter((term) => term.trim() !== '')
  if (all.length === 0) return true

  const parsed = parseLocation(event)
  const place = parsed ? [parsed.city, parsed.code, parsed.country] : [event.city ?? event.location ?? '']
  const haystack = normalize([event.name, ...place].join(' '))
  return all.some((term) => matchesTerm(haystack, term))
}

/** The IOC code when the text is exactly a country code or name ("fra", "France"), else null. */
function countryFromText(text: string): string | null {
  const code = countryCode(text)
  if (code) return code
  const wanted = normalize(text.trim())
  return Object.entries(COUNTRIES).find(([, { name }]) => normalize(name) === wanted)?.[0] ?? null
}

/**
 * Turns the text in the search field into a filter: a country becomes a country filter (its chip is ticked),
 * anything else a search term. The field is emptied. A term or country that is on already is not added twice.
 */
export function addSearchTerm(filters: EventFilters, text: string): EventFilters {
  const term = text.trim().replace(/\s+/g, ' ')
  if (!term) return { ...filters, query: '' }
  const code = countryFromText(term)
  if (code) {
    const countries = filters.countries.includes(code) ? filters.countries : [...filters.countries, code]
    return { ...filters, query: '', countries }
  }
  const known = filters.terms.some((item) => normalize(item) === normalize(term))
  return { ...filters, query: '', terms: known ? filters.terms : [...filters.terms, term] }
}

function addDays({ year, month, day }: CalendarDate, days: number): CalendarDate {
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}

/** The day before the same date `months` later, so 20 Oct + 3 months ends on 19 Jan. */
function addMonths(today: CalendarDate, months: number): CalendarDate {
  const target = new Date(Date.UTC(today.year, today.month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  const end = { year: target.getUTCFullYear(), month: target.getUTCMonth() + 1, day: Math.min(today.day, lastDay) }
  return addDays(end, -1)
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** First and last day of the selected period as `YYYY-MM-DD`, empty for an open end. */
export function periodRange({ period, from, to }: EventFilters, today: CalendarDate): { from: string; to: string } {
  switch (period) {
    case '7d':
      return { from: isoDate(today), to: isoDate(addDays(today, 6)) }
    case '30d':
      return { from: isoDate(today), to: isoDate(addDays(today, 29)) }
    case '3m':
      return { from: isoDate(today), to: isoDate(addMonths(today, 3)) }
    case 'custom':
      return { from: ISO_DATE.test(from) ? from : '', to: ISO_DATE.test(to) ? to : '' }
    default:
      return { from: '', to: '' }
  }
}

/** Events that take place on at least one day of the range, so running events count too. */
function matchesRange(event: SwimEvent, range: { from: string; to: string }): boolean {
  const start = isoDate(parseCalendarDate(event.dateStart))
  const end = isoDate(parseCalendarDate(event.dateEnd))
  return (!range.from || end >= range.from) && (!range.to || start <= range.to)
}

function matchesCountry(event: SwimEvent, countries: string[]): boolean {
  return countries.length === 0 || countries.includes(parseLocation(event)?.code ?? '')
}

function matchesSeries(event: SwimEvent, series: string): boolean {
  return series === '' || event.series?.name === series
}

export function matchesFilters(event: SwimEvent, filters: EventFilters, today: CalendarDate): boolean {
  return (
    matchesQuery(event, filters) &&
    matchesRange(event, periodRange(filters, today)) &&
    matchesCountry(event, filters.countries) &&
    matchesSeries(event, filters.series)
  )
}

/** The names of the series that `events` belong to, alphabetically, for the Series dropdown. */
export function eventSeries(events: SwimEvent[]): string[] {
  const names = new Set(events.map((event) => event.series?.name).filter((name): name is string => !!name))
  return [...names].sort((a, b) => a.localeCompare(b))
}

/**
 * The countries of `events` with how many events each has, for the country chips:
 * Switzerland first, then by number of events, then by code, as the chips show the code.
 */
export function eventCountries(events: SwimEvent[]): { code: string; country: string; count: number }[] {
  const countries = new Map<string, { code: string; country: string; count: number }>()
  for (const event of events) {
    const parsed = parseLocation(event)
    if (!parsed) continue
    const entry = countries.get(parsed.code) ?? { code: parsed.code, country: parsed.country, count: 0 }
    entry.count++
    countries.set(parsed.code, entry)
  }
  return [...countries.values()].sort(
    (a, b) =>
      Number(b.code === HOME_COUNTRY) - Number(a.code === HOME_COUNTRY) ||
      b.count - a.count ||
      a.code.localeCompare(b.code),
  )
}

function toPeriod(value: string | null): Period {
  return value && (PERIODS as readonly string[]).includes(value) ? (value as Period) : ''
}

/** Known IOC codes from `?country=SUI,FRA`, without duplicates. */
function toCountries(value: string | null): string[] {
  const codes = (value ?? '').split(',').map(countryCode)
  return [...new Set(codes.filter((code): code is string => code !== null))]
}

/** Filters from the page URL (`?q=basel&q=uster&when=30d&country=SUI`), so a filtered list can be shared. */
export function filtersFromUrl(url: URL): EventFilters {
  const params = url.searchParams
  const searched = params
    .getAll('q')
    .slice(0, 10)
    .reduce((filters, text) => addSearchTerm(filters, text.slice(0, 80)), {
      ...NO_FILTERS,
      countries: toCountries(params.get('country')),
    })
  return {
    query: '',
    terms: searched.terms,
    period: toPeriod(params.get('when')),
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    countries: searched.countries,
    series: (params.get('series') ?? '').trim().slice(0, 120),
  }
}

export function filtersToUrl(url: URL, { query, terms, period, from, to, countries, series }: EventFilters): URL {
  const next = new URL(url)
  const set = (name: string, value: string) =>
    value ? next.searchParams.set(name, value) : next.searchParams.delete(name)
  next.searchParams.delete('q')
  for (const term of [...terms, query.trim()]) if (term) next.searchParams.append('q', term)
  set('when', period)
  set('from', period === 'custom' ? from : '')
  set('to', period === 'custom' ? to : '')
  set('country', countries.join(','))
  set('series', series)
  return next
}

/** Consecutive events grouped under a label, e.g. by month or year. Keeps the order. */
export function groupBy<T>(items: T[], label: (item: T) => string): { label: string; items: T[] }[] {
  const groups: { label: string; items: T[] }[] = []
  for (const item of items) {
    const key = label(item)
    const last = groups.at(-1)
    if (last && last.label === key) last.items.push(item)
    else groups.push({ label: key, items: [item] })
  }
  return groups
}

/**
 * The year picked under Past: a year ("2025"), "all" for every year, or empty for the most
 * recent year with past events, which is what the Past tab opens on.
 */
export function pastYearFromUrl(url: URL): string {
  const value = url.searchParams.get('year') ?? ''
  return value === 'all' || /^\d{4}$/.test(value) ? value : ''
}

export function pastYearToUrl(url: URL, year: string): URL {
  const next = new URL(url)
  if (year) next.searchParams.set('year', year)
  else next.searchParams.delete('year')
  return next
}

/** The start years of `events` with how many events each has, newest first. */
export function eventYears(events: SwimEvent[]): { year: string; count: number }[] {
  const years = new Map<string, number>()
  for (const event of events) {
    const year = event.dateStart.slice(0, 4)
    years.set(year, (years.get(year) ?? 0) + 1)
  }
  return [...years].map(([year, count]) => ({ year, count })).sort((a, b) => b.year.localeCompare(a.year))
}
