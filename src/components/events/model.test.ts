import { describe, expect, it } from 'vitest'
import events from '../../../tests/fixtures/events.json'
import { parseCalendarDate } from '../../lib/countdown'
import { NO_FILTERS, type EventFilters } from '../../lib/filters'
import {
  activeFilters,
  countryChips,
  deriveLists,
  pastPageSize,
  revealView,
  seriesNames,
  shownAbove,
  splitFeatured,
  yearChips,
} from './model'
import type { ListEvent } from './types'

// The events function answers in start date order
const all = [...(events as ListEvent[])].sort((a, b) => a.dateStart.localeCompare(b.dateStart))
const today = parseCalendarDate('2026-12-05')
const withFilters = (changes: Partial<EventFilters>): EventFilters => ({ ...NO_FILTERS, ...changes })
const names = (list: ListEvent[]) => list.map((event) => event.name)

describe('deriveLists', () => {
  it('splits events by where they stand today, past ones most recent first', () => {
    const lists = deriveLists(all, NO_FILTERS, today)
    expect(names(lists.upcoming)).toEqual([
      'Swiss Open',
      'World Cup Stop 1',
      'Winter Training Camp',
      'Paris Masters',
      'Open Water Cup',
    ])
    expect(names(lists.past)).toEqual(['World Cup Stop 0', 'Autumn Meet', 'Summer Clinic'])
    expect(lists.live).toEqual([])
  })
  it('applies the filters to every list', () => {
    const lists = deriveLists(all, withFilters({ countries: ['SUI'] }), today)
    expect(names(lists.past)).toEqual(['Autumn Meet', 'Summer Clinic'])
    expect(lists.shown).toHaveLength(5)
  })
})

describe('splitFeatured', () => {
  it('shows the nearest upcoming event as "Next up" and takes it out of the list', () => {
    const { kind, featured, upcoming } = splitFeatured(deriveLists(all, NO_FILTERS, today))
    expect(kind).toBe('next')
    expect(names(featured)).toEqual(['Swiss Open'])
    expect(names(upcoming)).toEqual(['World Cup Stop 1', 'Winter Training Camp', 'Paris Masters', 'Open Water Cup'])
  })
  it('shows every event that starts on the nearest day under "Next up", and not the days after', () => {
    const twin: ListEvent = { ...all.find((event) => event.name === 'Swiss Open')!, id: 999, name: 'Same Day Cup' }
    const { featured, upcoming } = splitFeatured(deriveLists([...all, twin], NO_FILTERS, today))
    expect(names(featured).sort()).toEqual(['Same Day Cup', 'Swiss Open'])
    expect(names(upcoming)).toEqual(['World Cup Stop 1', 'Winter Training Camp', 'Paris Masters', 'Open Water Cup'])
  })
  it('shows every running event as "Happening now" and keeps the whole upcoming list', () => {
    // The Swiss Open runs in the days around its start
    const running = parseCalendarDate(all.find((event) => event.name === 'Swiss Open')!.dateStart.slice(0, 10))
    // at noon the Swiss Open (09:30) is under way; the clock is fixed so the test doesn't depend on when it runs
    const lists = deriveLists(all, NO_FILTERS, running, new Date(2026, 0, 1, 12, 0))
    const { kind, featured, upcoming } = splitFeatured(lists)
    expect(kind).toBe('live')
    expect(names(featured)).toEqual(names(lists.live))
    expect(upcoming).toEqual(lists.upcoming)
  })
  it('shows an event that starts today as "Next up" until its start time has passed, then as "Happening now"', () => {
    const start = parseCalendarDate(all.find((event) => event.name === 'Swiss Open')!.dateStart.slice(0, 10))
    const morning = new Date(2026, 0, 1, 8, 0)
    const noon = new Date(2026, 0, 1, 12, 0)
    const before = splitFeatured(deriveLists(all, NO_FILTERS, start, morning))
    expect(before.kind).toBe('next')
    expect(names(before.featured)).toContain('Swiss Open')
    const after = splitFeatured(deriveLists(all, NO_FILTERS, start, noon))
    expect(after.kind).toBe('live')
    expect(names(after.featured)).toContain('Swiss Open')
  })
  it('has nothing to feature when no event is left', () => {
    expect(splitFeatured({ live: [], upcoming: [] })).toEqual({ kind: null, featured: [], upcoming: [] })
  })
})

describe('countryChips', () => {
  it('counts the events of the open tab that match the other filters', () => {
    expect(countryChips(all, NO_FILTERS, today, 'upcoming').map((c) => [c.code, c.count])).toEqual([
      ['SUI', 3],
      ['FRA', 1],
      ['HUN', 1],
    ])
    expect(countryChips(all, NO_FILTERS, today, 'past').map((c) => c.code)).toEqual(['SUI', 'GER'])
  })
  it('keeps a selected country with no events so it can be unticked', () => {
    const chips = countryChips(all, withFilters({ countries: ['AUS'] }), today, 'upcoming')
    expect(chips.find((chip) => chip.code === 'AUS')).toMatchObject({ count: 0 })
  })
  it('does not hide other countries when one is picked', () => {
    const codes = countryChips(all, withFilters({ countries: ['FRA'] }), today, 'upcoming').map((c) => c.code)
    expect(codes).toEqual(['SUI', 'FRA', 'HUN'])
  })
})

describe('seriesNames', () => {
  it('lists series with running or upcoming events, and keeps a picked one', () => {
    expect(seriesNames(all, NO_FILTERS, today)).toEqual(['World Cup 2026'])
    expect(seriesNames(all, withFilters({ series: 'Gone' }), today)).toEqual(['World Cup 2026', 'Gone'])
  })
})

describe('yearChips', () => {
  const past = deriveLists(all, NO_FILTERS, today).past
  it('opens on the newest year', () => {
    expect(yearChips(past, '')).toMatchObject({ selected: '2026' })
  })
  it('keeps a picked year with no events', () => {
    expect(yearChips(past, '2020').years.map((y) => y.year)).toEqual(['2026', '2025', '2020'])
    expect(yearChips([], '').selected).toBe('all')
  })
})

describe('activeFilters', () => {
  it('is empty without filters', () => {
    expect(activeFilters(NO_FILTERS, today)).toEqual([])
  })
  it('lists each filter that is on, a country per entry', () => {
    const list = activeFilters(
      withFilters({ terms: ['basel'], period: '3m', countries: ['SUI', 'FRA'], series: 'X' }),
      today,
    )
    expect(list.map((item) => item.label)).toEqual(['basel', 'Next 3 months', 'Switzerland', 'France', 'X'])
    expect(list[2]?.countryCode).toBe('SUI')
  })
  it('words a custom period as its range', () => {
    const [chip] = activeFilters(withFilters({ period: 'custom', from: '2026-12-10', to: '2026-12-20' }), today)
    expect(chip?.label).toBe('10–20 Dec 2026')
    expect(activeFilters(withFilters({ period: 'custom', from: '2026-12-10' }), today)[0]?.label).toBe(
      'From 10 Dec 2026',
    )
    expect(activeFilters(withFilters({ period: 'custom' }), today)).toEqual([])
  })
  it('takes one filter off and leaves the others', () => {
    const filters = withFilters({ period: '30d', from: '', countries: ['SUI', 'FRA'], series: 'X' })
    const [period, sui] = activeFilters(filters, today)
    expect(period?.remove(filters)).toMatchObject({ period: '', countries: ['SUI', 'FRA'], series: 'X' })
    expect(sui?.remove(filters)).toMatchObject({ period: '30d', countries: ['FRA'] })
  })
})

describe('pastPageSize', () => {
  it('lists everything until the browser takes over, then pages', () => {
    expect(pastPageSize(false, true)).toBe(Infinity)
    expect(pastPageSize(true, true)).toBe(20)
    expect(pastPageSize(true, false)).toBe(10)
  })
})

describe('revealView', () => {
  it('opens the upcoming tab for an upcoming event', () => {
    expect(revealView(all, 2, NO_FILTERS, today, 20)).toMatchObject({ tab: 'upcoming', clearFilters: false })
  })
  it('clears filters that hide the event', () => {
    expect(revealView(all, 2, withFilters({ query: 'zzz' }), today, 20)).toMatchObject({ clearFilters: true })
  })
  it('finds the year and page of a past event', () => {
    expect(revealView(all, 7, NO_FILTERS, today, 20)).toMatchObject({ tab: 'past', pastYear: '2025', pastPages: 1 })
    // the newest year needs nothing in the URL
    expect(revealView(all, 6, NO_FILTERS, today, 20)).toMatchObject({ tab: 'past', pastYear: '' })
    expect(revealView(all, 6, NO_FILTERS, today, 1)).toMatchObject({ pastPages: 2 })
  })
  it('does nothing for an unknown event', () => {
    expect(revealView(all, 999, NO_FILTERS, today, 20)).toBeNull()
  })
})

describe('shownAbove', () => {
  const one = [{ name: 'Junior Swimming Championships 2027' }]
  it('says the only upcoming match is the Next up card', () => {
    expect(shownAbove(true, 0, 'next', one)).toEqual({
      text: 'The only upcoming match is shown above as Next up: Junior Swimming Championships 2027.',
      action: 'Show it',
    })
  })
  it('counts several Next up matches', () => {
    expect(shownAbove(true, 0, 'next', [{ name: 'A' }, { name: 'B' }])).toEqual({
      text: 'The 2 upcoming matches are shown above as Next up.',
      action: 'Show them',
    })
  })
  it('says the only match is happening now', () => {
    expect(shownAbove(true, 0, 'live', one)?.text).toBe(
      'The only match is happening now and shown above: Junior Swimming Championships 2027.',
    )
  })
  it('counts several running matches', () => {
    expect(shownAbove(true, 0, 'live', [{ name: 'A' }, { name: 'B' }])).toEqual({
      text: 'The 2 matches are happening now and shown above.',
      action: 'Show them',
    })
  })
  it('stays quiet without filters, with a list to show, or with nothing above', () => {
    expect(shownAbove(false, 0, 'next', one)).toBeNull()
    expect(shownAbove(true, 3, 'next', one)).toBeNull()
    expect(shownAbove(true, 0, null, [])).toBeNull()
  })
})
