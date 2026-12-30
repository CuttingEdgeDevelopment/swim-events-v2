import { describe, expect, it } from 'vitest'
import type { SwimEvent } from '../../lib/supabase'
import { countdownParts, embedOptions, startMoment, widgetEvents } from './model'

const today = new Date(2026, 11, 5, 12, 0)
const on = (month: number, day: number, hour = 12, minute = 0) => new Date(2026, month - 1, day, hour, minute)
const event = (id: number, dateStart: string, dateEnd = dateStart, country = 'SUI'): SwimEvent =>
  ({ id, name: `Event ${id}`, city: 'Basel', country, dateStart, dateEnd, link: null }) as unknown as SwimEvent
const options = (limit = 5, countries: string[] = []) => ({ limit, countries, heading: true })

describe('embedOptions', () => {
  it('has safe defaults', () => {
    expect(embedOptions(new URLSearchParams(''))).toEqual({ limit: 6, countries: [], heading: true })
  })
  it('keeps the limit between 1 and 20', () => {
    expect(embedOptions(new URLSearchParams('limit=0')).limit).toBe(1)
    expect(embedOptions(new URLSearchParams('limit=99')).limit).toBe(20)
    expect(embedOptions(new URLSearchParams('limit=abc')).limit).toBe(6)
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
    expect(result.next).toEqual([])
    expect(result.upcoming.map((e) => e.id)).toEqual([3, 4])
  })
  it('counts down to the next event when nothing is running', () => {
    const result = widgetEvents(events, options(), on(12, 8))
    expect(result.live).toEqual([])
    expect(result.next.map((e) => e.id)).toEqual([3])
    expect(result.upcoming.map((e) => e.id)).toEqual([4])
  })
  it('limits the upcoming list, not the next up event', () => {
    const result = widgetEvents(events, options(1), on(12, 8))
    expect(result.next.map((e) => e.id)).toEqual([3])
    expect(result.upcoming.map((e) => e.id)).toEqual([4])
  })
  it('puts every event of the nearest day under next up, on top of the upcoming limit', () => {
    const sameDay = [event(1, '2026-12-10'), event(2, '2026-12-10'), event(3, '2026-12-11'), event(4, '2026-12-12')]
    const result = widgetEvents(sameDay, options(2), today)
    expect(result.next.map((e) => e.id)).toEqual([1, 2])
    expect(result.upcoming.map((e) => e.id)).toEqual([3, 4])
  })
  it('keeps only the chosen countries', () => {
    const mixed = [event(1, '2026-12-10', '2026-12-10', 'SUI'), event(2, '2026-12-11', '2026-12-11', 'ITA')]
    const result = widgetEvents(mixed, options(5, ['ITA']), today)
    expect(result.next.map((e) => e.id)).toEqual([2])
  })
  it('shows nothing for no events', () => {
    expect(widgetEvents([], options(), today)).toEqual({ live: [], next: [], upcoming: [] })
  })

  describe('on the day an event starts', () => {
    const starting = [{ ...event(1, '2026-12-10'), startTime: '09:30' }, event(2, '2026-12-12')]
    it('keeps counting down until its start time', () => {
      const result = widgetEvents(starting, options(), on(12, 10, 9, 29))
      expect(result.live).toEqual([])
      expect(result.next.map((e) => e.id)).toEqual([1])
    })
    it('moves it to happening now at its start time', () => {
      const result = widgetEvents(starting, options(), on(12, 10, 9, 30))
      expect(result.live.map((e) => e.id)).toEqual([1])
      expect(result.next).toEqual([])
      expect(result.upcoming.map((e) => e.id)).toEqual([2])
    })
    it('uses 09:00 when there is no start time', () => {
      const plain = [event(1, '2026-12-10')]
      expect(widgetEvents(plain, options(), on(12, 10, 8, 59)).next.map((e) => e.id)).toEqual([1])
      expect(widgetEvents(plain, options(), on(12, 10, 9, 0)).live.map((e) => e.id)).toEqual([1])
    })
    it('lists a later start today under upcoming while another event runs', () => {
      const both = [event(1, '2026-12-09', '2026-12-11'), { ...event(2, '2026-12-10'), startTime: '18:00' }]
      const result = widgetEvents(both, options(), on(12, 10, 10, 0))
      expect(result.live.map((e) => e.id)).toEqual([1])
      expect(result.upcoming.map((e) => e.id)).toEqual([2])
    })
  })
})

describe('startMoment', () => {
  it('is the first day at the start time', () => {
    expect(startMoment({ dateStart: '2026-12-10', startTime: '09:30' })).toEqual(new Date(2026, 11, 10, 9, 30))
  })
  it('falls back to 09:00', () => {
    expect(startMoment({ dateStart: '2026-12-10', startTime: null })).toEqual(new Date(2026, 11, 10, 9, 0))
    expect(startMoment({ dateStart: '2026-12-10', startTime: 'soon' })).toEqual(new Date(2026, 11, 10, 9, 0))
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
