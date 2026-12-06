import { describe, expect, it } from 'vitest'
import type { SwimEvent } from '../../lib/supabase'
import { countdownParts, dateText, embedOptions, widgetEvents } from './model'

const today = { year: 2026, month: 12, day: 5 }
const event = (id: number, dateStart: string, dateEnd = dateStart, country = 'SUI'): SwimEvent =>
  ({ id, name: `Event ${id}`, city: 'Basel', country, dateStart, dateEnd, link: null }) as unknown as SwimEvent
const options = (limit = 5, countries: string[] = []) => ({ limit, countries, heading: true })

describe('embedOptions', () => {
  it('has safe defaults', () => {
    expect(embedOptions(new URLSearchParams(''))).toEqual({ limit: 5, countries: [], heading: true })
  })
  it('keeps the limit between 1 and 20', () => {
    expect(embedOptions(new URLSearchParams('limit=0')).limit).toBe(1)
    expect(embedOptions(new URLSearchParams('limit=99')).limit).toBe(20)
    expect(embedOptions(new URLSearchParams('limit=abc')).limit).toBe(5)
    expect(embedOptions(new URLSearchParams('limit=3')).limit).toBe(3)
  })
  it('reads countries and drops unknown ones', () => {
    expect(embedOptions(new URLSearchParams('country=SUI, ITA,xx')).countries).toEqual(['SUI', 'ITA'])
  })
  it('hides the heading only for heading=0', () => {
    expect(embedOptions(new URLSearchParams('heading=0')).heading).toBe(false)
    expect(embedOptions(new URLSearchParams('heading=1')).heading).toBe(true)
  })
})

describe('widgetEvents', () => {
  const events = [
    event(4, '2026-12-20'),
    event(1, '2026-12-04', '2026-12-06'),
    event(3, '2026-12-10'),
    event(2, '2026-12-05'),
    event(0, '2026-11-01'),
  ]
  it('puts running events under live, with no next up', () => {
    const result = widgetEvents(events, options(), today)
    expect(result.live.map((e) => e.id)).toEqual([1, 2])
    expect(result.next).toBeNull()
    expect(result.upcoming.map((e) => e.id)).toEqual([3, 4])
  })
  it('counts down to the next event when nothing is running', () => {
    const result = widgetEvents(events, options(), { year: 2026, month: 12, day: 8 })
    expect(result.live).toEqual([])
    expect(result.next?.id).toBe(3)
    expect(result.upcoming.map((e) => e.id)).toEqual([4])
  })
  it('limits the upcoming list, not the next up event', () => {
    const result = widgetEvents(events, options(1), { year: 2026, month: 12, day: 8 })
    expect(result.next?.id).toBe(3)
    expect(result.upcoming.map((e) => e.id)).toEqual([4])
  })
  it('keeps only the chosen countries', () => {
    const mixed = [event(1, '2026-12-10', '2026-12-10', 'SUI'), event(2, '2026-12-11', '2026-12-11', 'ITA')]
    const result = widgetEvents(mixed, options(5, ['ITA']), today)
    expect(result.next?.id).toBe(2)
  })
  it('shows nothing for no events', () => {
    expect(widgetEvents([], options(), today)).toEqual({ live: [], next: null, upcoming: [] })
  })
})

describe('countdownParts', () => {
  const now = new Date(2026, 11, 5, 10, 0, 0)
  it('splits the time left into days, hours and minutes', () => {
    expect(countdownParts(new Date(2026, 11, 8, 13, 25, 0), now)).toEqual({ days: 3, hours: 3, minutes: 25 })
  })
  it('rounds up to the next minute', () => {
    expect(countdownParts(new Date(2026, 11, 5, 10, 0, 1), now)).toEqual({ days: 0, hours: 0, minutes: 1 })
  })
  it('never goes below zero', () => {
    expect(countdownParts(new Date(2026, 11, 5, 9, 0, 0), now)).toEqual({ days: 0, hours: 0, minutes: 0 })
    expect(countdownParts(now, now)).toEqual({ days: 0, hours: 0, minutes: 0 })
  })
})

describe('dateText', () => {
  it('writes one day and a range', () => {
    expect(dateText({ dateStart: '2026-12-02', dateEnd: '2026-12-07' })).toBe('2–7 Dec 2026')
    expect(dateText({ dateStart: '2026-12-02', dateEnd: '2026-12-02' })).toBe('2 Dec 2026')
  })
})
