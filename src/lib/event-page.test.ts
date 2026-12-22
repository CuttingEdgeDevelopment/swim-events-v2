import { describe, expect, it } from 'vitest'
import type { SwimEvent } from './supabase'
import { parseCalendarDate } from './countdown'
import {
  correctedPath,
  courseLabel,
  eventFacts,
  quickLinks,
  latestFor,
  endedDate,
  federationLabel,
  pageDescription,
  pageStatus,
  pageTitle,
  relatedEvents,
  seriesHeading,
  toPageEvent,
  weekdayRange,
} from './event-page'

const today = parseCalendarDate('2026-12-20')
const event = (dateStart: string, dateEnd = dateStart, startTime: string | null = null) => ({
  dateStart,
  dateEnd,
  startTime,
})

describe('courseLabel', () => {
  it('writes the course out', () => {
    expect(courseLabel('LCM')).toBe('Long course (50 m)')
    expect(courseLabel('SCM')).toBe('Short course (25 m)')
    expect(courseLabel('SCY')).toBe('Short course yards (25 yd)')
    expect(courseLabel('OW')).toBe('Open water')
  })
  it('has nothing for no course and shows an unknown code as stored', () => {
    expect(courseLabel(null)).toBeNull()
    expect(courseLabel(undefined)).toBeNull()
    expect(courseLabel('XYZ')).toBe('XYZ')
  })
})

describe('federationLabel', () => {
  it('gives the full name with the abbreviation in brackets', () => {
    expect(federationLabel({ abbreviation: 'WA', name: 'World Aquatics' })).toBe('World Aquatics (WA)')
  })
  it('does not repeat a name that is its own abbreviation', () => {
    expect(federationLabel({ abbreviation: 'LEN', name: 'LEN' })).toBe('LEN')
  })
  it('has nothing without a governing body', () => {
    expect(federationLabel(null)).toBeNull()
  })
})

describe('pageStatus', () => {
  it('is Tomorrow the day before and nothing further away', () => {
    expect(pageStatus(event('2026-12-21'), today)).toBe('tomorrow')
    expect(pageStatus(event('2026-12-25'), today)).toBeNull()
  })
  it('says an event that starts today starts today until its start time, then is ongoing', () => {
    const morning = new Date(2026, 11, 20, 8, 0)
    const noon = new Date(2026, 11, 20, 12, 0)
    expect(pageStatus(event('2026-12-20', '2026-12-20', '09:30'), today, morning)).toBe('today')
    expect(pageStatus(event('2026-12-20', '2026-12-20', '09:30'), today, noon)).toBe('ongoing')
    // no start time: 09:00
    expect(pageStatus(event('2026-12-20'), today, morning)).toBe('today')
    expect(pageStatus(event('2026-12-20'), today, noon)).toBe('ongoing')
  })
  it('is ongoing on the days in between and ended after the last day', () => {
    expect(pageStatus(event('2026-12-18', '2026-12-22'), today)).toBe('ongoing')
    expect(pageStatus(event('2026-12-10', '2026-12-12'), today)).toBe('ended')
    expect(pageStatus(event('2026-12-18', '2026-12-20'), today)).toBe('ongoing')
  })
})

describe('relatedEvents', () => {
  const series = { name: 'World Cup 2026', website: null }
  const all = [
    { id: 3, dateStart: '2027-02-05', series },
    { id: 1, dateStart: '2026-12-18', series },
    { id: 2, dateStart: '2026-11-20', series },
    { id: 4, dateStart: '2026-12-01', series: { name: 'Other Series', website: null } },
    { id: 5, dateStart: '2026-12-02', series: null },
  ]
  it('lists the other events of the series in date order, past ones included', () => {
    expect(relatedEvents(all[1], all).map((e) => e.id)).toEqual([2, 3])
  })
  it('keeps to one season when events have one', () => {
    const wc = { name: 'World Cup', website: null }
    const seasons = [
      { id: 1, dateStart: '2025-10-10', series: wc, seriesSeason: '2025/26' },
      { id: 2, dateStart: '2026-02-10', series: wc, seriesSeason: '2025/26' },
      { id: 3, dateStart: '2026-10-09', series: wc, seriesSeason: '2026/27' },
      { id: 4, dateStart: '2026-02-12', series: wc, seriesSeason: null },
    ]
    expect(relatedEvents(seasons[0], seasons).map((e) => e.id)).toEqual([2])
    expect(relatedEvents(seasons[2], seasons)).toEqual([])
    // an event without a season is listed with other events without one only
    expect(relatedEvents(seasons[3], seasons)).toEqual([])
  })
  it('has none for an event without a series', () => {
    expect(relatedEvents(all[4], all)).toEqual([])
  })
  it('has none when the event is alone in its series', () => {
    expect(relatedEvents(all[3], all)).toEqual([])
  })
})

describe('seriesHeading', () => {
  const series = { name: 'World Cup', website: null }
  it('adds the season', () => {
    expect(seriesHeading({ series, seriesSeason: '2025/26' })).toBe('World Cup 2025/26')
  })
  it('leaves the name as it is without a season or when the name has it', () => {
    expect(seriesHeading({ series, seriesSeason: null })).toBe('World Cup')
    expect(seriesHeading({ series: { name: 'World Cup 2026', website: null }, seriesSeason: '2026' })).toBe(
      'World Cup 2026',
    )
  })
})

describe('dates and texts', () => {
  const sample = {
    name: 'World  Cup Stop 1',
    city: 'Budapest',
    country: 'HUN',
    dateStart: '2026-12-18',
    dateEnd: '2026-12-20',
  }
  it('writes the last day of an event', () => {
    expect(endedDate({ dateEnd: '2026-11-22' })).toBe('22 Nov 2026')
  })
  it('writes a range with weekdays', () => {
    expect(weekdayRange({ dateStart: '2027-01-15', dateEnd: '2027-01-17' })).toBe('Fri 15 – Sun 17 Jan 2027')
    expect(weekdayRange({ dateStart: '2026-12-20', dateEnd: '2026-12-20' })).toBe('Sun 20 Dec 2026')
  })
  it('puts the name, place and dates in the title', () => {
    expect(pageTitle(sample)).toBe('World Cup Stop 1, Budapest (HUN), 18–20 Dec 2026')
  })
  it('describes the event in one sentence', () => {
    expect(pageDescription(sample)).toContain('World Cup Stop 1 in Budapest, Hungary, 18–20 Dec 2026.')
  })
})

describe('page event', () => {
  const full = {
    id: 7,
    name: 'World Cup Stop 1',
    city: 'Budapest',
    country: 'HUN',
    dateStart: '2027-01-02',
    dateEnd: '2027-01-04',
    link: 'https://example.com/wc1',
    course: 'LCM',
    venue: 'Arena',
    price: 'Free',
    athletes: ['Anna'],
    federation: { abbreviation: 'WA', name: 'World Aquatics' },
    series: { name: 'World Cup', website: null },
    seriesSeason: '2026/27',
    type: 'competition',
    ticketsLink: 'https://example.com/tickets',
  } as SwimEvent

  it('keeps the season and leaves out what is empty', () => {
    const page = toPageEvent({ ...full, host: null, resultsLink: '' })
    expect(page.seriesSeason).toBe('2026/27')
    expect('host' in page).toBe(false)
    expect('resultsLink' in page).toBe(false)
  })
  it('lists the rows that have a value, in order', () => {
    expect(eventFacts(toPageEvent(full)).map((fact) => fact.label)).toEqual([
      'Course',
      'Venue',
      'Governing body',
      'Series',
    ])
    expect(eventFacts(toPageEvent(full)).find((fact) => fact.label === 'Series')?.value).toBe('World Cup 2026/27')
  })
  it('lists the price in Details only when there is no tickets link to carry it', () => {
    expect(eventFacts(toPageEvent(full)).some((fact) => fact.label === 'Price')).toBe(false)
    const noTickets = toPageEvent({ ...full, ticketsLink: null })
    expect(eventFacts(noTickets).find((fact) => fact.label === 'Price')?.value).toBe('Free')
  })

  describe('latestFor', () => {
    it('gives the changed event', () => {
      const latest = latestFor(7, [{ ...full, dateStart: '2027-01-09', dateEnd: '2027-01-11' }])
      expect(latest?.dateStart).toBe('2027-01-09')
    })
    it('gives null when the list no longer has the event', () => {
      expect(latestFor(7, [{ ...full, id: 8 }])).toBeNull()
    })
    it('leaves the page as built when the list is empty', () => {
      expect(latestFor(7, [])).toBeUndefined()
    })
  })
})

describe('correctedPath', () => {
  const path = '/events/175/world-cup-stop-3'
  it('has nothing to correct at the right address, with or without a trailing slash', () => {
    expect(correctedPath(path, path)).toBeNull()
    expect(correctedPath(`${path}/`, path)).toBeNull()
  })
  it('gives the right address for a wrong name, an old name or no name', () => {
    expect(correctedPath('/events/175/anything', path)).toBe(path)
    expect(correctedPath('/events/175/old-name/', path)).toBe(path)
    expect(correctedPath('/events/175/', path)).toBe(path)
  })
})

describe('quickLinks', () => {
  const links = {
    link: 'https://www.example.com/wc',
    resultsLink: 'https://results.example.com/wc',
    ticketsLink: 'https://tickets.example.com/wc',
    price: '€30.00',
  }

  it('lists the website, results and tickets that the event has, with where each goes', () => {
    expect(quickLinks(links, false)).toEqual([
      { icon: 'globe', label: 'Official website', href: links.link, detail: 'example.com' },
      { icon: 'trophy', label: 'Results', href: links.resultsLink, detail: 'results.example.com' },
      { icon: 'ticket', label: 'Tickets', href: links.ticketsLink, detail: '€30.00 · tickets.example.com' },
    ])
  })

  it('puts the results first once the event has ended', () => {
    expect(quickLinks(links, true).map((link) => link.label)).toEqual(['Results', 'Official website', 'Tickets'])
  })

  it('leaves out links the event does not have, and shows the price only on the tickets', () => {
    expect(quickLinks({ link: links.link, price: '€30.00' }, false)).toEqual([
      { icon: 'globe', label: 'Official website', href: links.link, detail: 'example.com' },
    ])
    expect(quickLinks({ link: null }, false)).toEqual([])
  })

  it('shows no host for an address that is not a link', () => {
    expect(quickLinks({ link: 'not a link' }, false)[0]?.detail).toBe('')
  })
})
