import { describe, expect, it } from 'vitest'
import events from '../../tests/fixtures/events.json'
import { parseCalendarDate } from './countdown'
import {
  NO_FILTERS,
  addSearchTerm,
  eventCountries,
  eventSeries,
  eventYears,
  filtersFromUrl,
  filtersToUrl,
  groupBy,
  hasFilters,
  matchesFilters,
  pastYearFromUrl,
  pastYearToUrl,
  periodRange,
  type EventFilters,
} from './filters'
import type { SwimEvent } from './supabase'

const all = events as SwimEvent[]
const today = parseCalendarDate('2026-12-05')
const withFilters = (changes: Partial<EventFilters>): EventFilters => ({ ...NO_FILTERS, ...changes })
const names = (filters: EventFilters) => all.filter((e) => matchesFilters(e, filters, today)).map((e) => e.name)

describe('hasFilters', () => {
  it('is false for no filters and for blank text', () => {
    expect(hasFilters(NO_FILTERS)).toBe(false)
    expect(hasFilters(withFilters({ query: '   ' }))).toBe(false)
  })
  it('is true when anything is set', () => {
    expect(hasFilters(withFilters({ query: 'a' }))).toBe(true)
    expect(hasFilters(withFilters({ period: '7d' }))).toBe(true)
    expect(hasFilters(withFilters({ countries: ['SUI'] }))).toBe(true)
    expect(hasFilters(withFilters({ series: 'x' }))).toBe(true)
  })
})

describe('periodRange', () => {
  it('7 days includes today and the six after', () => {
    expect(periodRange(withFilters({ period: '7d' }), today)).toEqual({ from: '2026-12-05', to: '2026-12-11' })
  })
  it('30 days', () => {
    expect(periodRange(withFilters({ period: '30d' }), today)).toEqual({ from: '2026-12-05', to: '2027-01-03' })
  })
  it('3 months ends the day before the same date', () => {
    expect(periodRange(withFilters({ period: '3m' }), today)).toEqual({ from: '2026-12-05', to: '2027-03-04' })
  })
  it('3 months clamps to the end of a short month', () => {
    expect(periodRange(withFilters({ period: '3m' }), parseCalendarDate('2026-11-30'))).toEqual({
      from: '2026-11-30',
      to: '2027-02-27',
    })
  })
  it('custom uses valid dates only', () => {
    expect(periodRange(withFilters({ period: 'custom', from: '2026-12-01', to: 'nope' }), today)).toEqual({
      from: '2026-12-01',
      to: '',
    })
  })
  it('is open without a period', () => {
    expect(periodRange(NO_FILTERS, today)).toEqual({ from: '', to: '' })
  })
})

describe('matchesFilters', () => {
  it('matches everything without filters', () => {
    expect(names(NO_FILTERS)).toHaveLength(all.length)
  })
  it('ignores accents and case in the search, and needs every word', () => {
    expect(names(withFilters({ query: 'zurich' }))).toEqual(['Winter Training Camp'])
    expect(names(withFilters({ query: 'WORLD cup budapest' }))).toEqual(['World Cup Stop 1'])
    expect(names(withFilters({ query: 'world nothing' }))).toEqual([])
  })
  it('finds events by country name', () => {
    expect(names(withFilters({ query: 'france' }))).toEqual(['Paris Masters'])
  })
  it('filters by period, counting events that are already running', () => {
    expect(names(withFilters({ period: '7d' }))).toEqual([])
    expect(names(withFilters({ period: '30d' }))).toEqual(['Swiss Open', 'World Cup Stop 1'])
    expect(names(withFilters({ period: 'custom', from: '2026-11-21', to: '2026-11-21' }))).toEqual(['World Cup Stop 0'])
  })
  it('filters by country, any of several', () => {
    expect(names(withFilters({ countries: ['FRA', 'GER'] })).sort()).toEqual(['Paris Masters', 'World Cup Stop 0'])
  })
  it('filters by series', () => {
    expect(names(withFilters({ series: 'World Cup 2026' })).sort()).toEqual(['World Cup Stop 0', 'World Cup Stop 1'])
  })
  it('combines filters', () => {
    expect(names(withFilters({ query: 'cup', countries: ['HUN'] }))).toEqual(['World Cup Stop 1'])
  })
})

describe('eventSeries / eventCountries / eventYears', () => {
  it('lists series once, alphabetically', () => {
    expect(eventSeries(all)).toEqual(['World Cup 2026'])
  })
  it('puts Switzerland first, then by count', () => {
    const countries = eventCountries(all)
    expect(countries[0]).toMatchObject({ code: 'SUI', count: 5 })
    expect(countries.map((c) => c.code)).toEqual(['SUI', 'FRA', 'GER', 'HUN'])
  })
  it('counts start years, newest first', () => {
    expect(eventYears(all)).toEqual([
      { year: '2027', count: 3 },
      { year: '2026', count: 4 },
      { year: '2025', count: 1 },
    ])
  })
})

describe('addSearchTerm', () => {
  it('adds a term and empties the field', () => {
    expect(addSearchTerm(withFilters({ query: ' Uster ' }), ' Uster ')).toMatchObject({ query: '', terms: ['Uster'] })
  })
  it('does not add the same term twice, ignoring case and accents', () => {
    const once = addSearchTerm(NO_FILTERS, 'Zürich')
    expect(addSearchTerm(once, 'zurich').terms).toEqual(['Zürich'])
  })
  it('ticks a country by code or name, in any case', () => {
    expect(addSearchTerm(NO_FILTERS, 'fra').countries).toEqual(['FRA'])
    expect(addSearchTerm(NO_FILTERS, 'FRANCE').countries).toEqual(['FRA'])
    expect(addSearchTerm(withFilters({ countries: ['FRA'] }), 'France').countries).toEqual(['FRA'])
  })
  it('keeps a part of a name as a term', () => {
    expect(addSearchTerm(NO_FILTERS, 'Fran')).toMatchObject({ terms: ['Fran'], countries: [] })
  })
  it('ignores blank text', () => {
    expect(addSearchTerm(NO_FILTERS, '   ')).toEqual(NO_FILTERS)
  })
})

describe('terms in the search', () => {
  it('matches an event that fits any term', () => {
    expect(names(withFilters({ terms: ['zurich', 'budapest'] }))).toEqual(
      ['World Cup Stop 1', 'Winter Training Camp'].sort(
        (a, b) =>
          names(withFilters({ terms: ['zurich', 'budapest'] })).indexOf(a) -
          names(withFilters({ terms: ['zurich', 'budapest'] })).indexOf(b),
      ),
    )
  })
})

describe('filters in the URL', () => {
  const base = new URL('https://swim-events.com/')
  it('round-trips', () => {
    const filters = withFilters({
      terms: ['basel', 'uster'],
      period: 'custom',
      from: '2026-12-01',
      to: '2026-12-31',
      countries: ['SUI', 'FRA'],
      series: 'World Cup 2026',
    })
    expect(filtersFromUrl(filtersToUrl(base, filters))).toEqual(filters)
  })
  it('writes each term as its own q and takes an old ?q= as one term', () => {
    const url = filtersToUrl(base, withFilters({ terms: ['Uster', 'Basel'], query: 'zu' }))
    expect(url.search).toBe('?q=Uster&q=Basel&q=zu')
    expect(filtersFromUrl(new URL('https://swim-events.com/?q=Uster')).terms).toEqual(['Uster'])
  })
  it('turns a country in q into a country filter', () => {
    expect(filtersFromUrl(new URL('https://swim-events.com/?q=france&q=Uster'))).toMatchObject({
      terms: ['Uster'],
      countries: ['FRA'],
    })
  })
  it('drops from and to unless the period is custom', () => {
    const url = filtersToUrl(base, withFilters({ period: '7d', from: '2026-12-01', to: '2026-12-31' }))
    expect(url.search).toBe('?when=7d')
  })
  it('ignores unknown periods and country codes, and duplicates', () => {
    const url = new URL('https://swim-events.com/?when=forever&country=SUI,SUI,ZZZ')
    expect(filtersFromUrl(url)).toMatchObject({ period: '', countries: ['SUI'] })
  })
  it('removes parameters when the filters are cleared', () => {
    expect(filtersToUrl(new URL('https://swim-events.com/?q=a&when=7d'), NO_FILTERS).search).toBe('')
  })
})

describe('past year in the URL', () => {
  it('accepts a year or "all", otherwise empty', () => {
    expect(pastYearFromUrl(new URL('https://x.test/?year=2025'))).toBe('2025')
    expect(pastYearFromUrl(new URL('https://x.test/?year=all'))).toBe('all')
    expect(pastYearFromUrl(new URL('https://x.test/?year=abc'))).toBe('')
  })
  it('sets and removes the parameter', () => {
    const url = new URL('https://x.test/')
    expect(pastYearToUrl(url, '2025').search).toBe('?year=2025')
    expect(pastYearToUrl(new URL('https://x.test/?year=2025'), '').search).toBe('')
  })
})

describe('groupBy', () => {
  it('groups consecutive items and keeps the order', () => {
    expect(groupBy(['a1', 'a2', 'b1', 'a3'], (s) => s[0])).toEqual([
      { label: 'a', items: ['a1', 'a2'] },
      { label: 'b', items: ['b1'] },
      { label: 'a', items: ['a3'] },
    ])
  })
})
