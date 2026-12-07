import { describe, expect, it } from 'vitest'
import {
  dateRangeSeparator,
  daysBetween,
  eventProgress,
  eventTiming,
  formatDateRange,
  weekdayName,
  hasStarted,
  isoDate,
  localToday,
  parseCalendarDate,
} from './countdown'

const day = (value: string) => parseCalendarDate(value)

describe('parseCalendarDate / isoDate', () => {
  it('reads the date part and ignores a time', () => {
    expect(parseCalendarDate('2026-12-05T10:30:00Z')).toEqual({ year: 2026, month: 12, day: 5 })
  })
  it('writes zero-padded dates', () => {
    expect(isoDate({ year: 2026, month: 3, day: 4 })).toBe('2026-03-04')
  })
})

describe('daysBetween', () => {
  it('counts whole days, negative backwards', () => {
    expect(daysBetween(day('2026-12-05'), day('2026-12-12'))).toBe(7)
    expect(daysBetween(day('2026-12-12'), day('2026-12-05'))).toBe(-7)
  })
  it('crosses month, year and leap-day boundaries', () => {
    expect(daysBetween(day('2026-12-30'), day('2027-01-02'))).toBe(3)
    expect(daysBetween(day('2028-02-28'), day('2028-03-01'))).toBe(2)
  })
  it('is not affected by daylight saving changes', () => {
    expect(daysBetween(day('2026-03-28'), day('2026-03-30'))).toBe(2)
    expect(daysBetween(day('2026-10-24'), day('2026-10-26'))).toBe(2)
  })
})

describe('localToday', () => {
  it('uses the local calendar date', () => {
    expect(localToday(new Date(2026, 11, 5, 23, 59))).toEqual({ year: 2026, month: 12, day: 5 })
  })
})

describe('eventTiming', () => {
  const today = day('2026-12-05')
  it('is upcoming with the days to go', () => {
    expect(eventTiming('2026-12-08', '2026-12-09', today)).toEqual({ kind: 'upcoming', daysToGo: 3 })
  })
  it('is today on the start day', () => {
    expect(eventTiming('2026-12-05', '2026-12-07', today)).toEqual({ kind: 'today' })
  })
  it('is ongoing between start and end, including the last day', () => {
    expect(eventTiming('2026-12-03', '2026-12-05', today)).toEqual({ kind: 'ongoing' })
    expect(eventTiming('2026-12-03', '2026-12-07', today)).toEqual({ kind: 'ongoing' })
  })
  it('is past the day after the end', () => {
    expect(eventTiming('2026-12-03', '2026-12-04', today)).toEqual({ kind: 'past', daysAgo: 1 })
  })
})

describe('formatDateRange', () => {
  it('one-day events have no start', () => {
    expect(formatDateRange('2026-10-19', '2026-10-19')).toEqual({ start: null, end: '19 Oct 2026' })
  })
  it('same month', () => {
    expect(formatDateRange('2026-12-02', '2026-12-07')).toEqual({ start: '2', end: '7 Dec 2026' })
  })
  it('different months, same year', () => {
    expect(formatDateRange('2026-11-28', '2026-12-03')).toEqual({ start: '28 Nov', end: '3 Dec 2026' })
  })
  it('different years', () => {
    expect(formatDateRange('2026-12-30', '2027-01-02')).toEqual({ start: '30 Dec 2026', end: '2 Jan 2027' })
  })
})

describe('weekdayName', () => {
  it('names the weekday of a calendar date', () => {
    expect(weekdayName(day('2026-10-24'))).toBe('Sat')
    expect(weekdayName(day('2026-10-25'))).toBe('Sun')
    expect(weekdayName(day('2026-12-07'))).toBe('Mon')
    expect(weekdayName(day('2028-02-29'))).toBe('Tue')
  })
})

describe('formatDateRange with weekdays', () => {
  const weekdays = { weekdays: true }
  it('one-day events', () => {
    expect(formatDateRange('2026-10-24', '2026-10-24', weekdays)).toEqual({ start: null, end: 'Sat 24 Oct 2026' })
  })
  it('same month', () => {
    expect(formatDateRange('2026-10-24', '2026-10-25', weekdays)).toEqual({ start: 'Sat 24', end: 'Sun 25 Oct 2026' })
  })
  it('different months, same year', () => {
    expect(formatDateRange('2026-10-31', '2026-11-13', weekdays)).toEqual({ start: 'Sat 31 Oct', end: 'Fri 13 Nov 2026' })
  })
  it('different years', () => {
    expect(formatDateRange('2026-12-30', '2027-01-02', weekdays)).toEqual({
      start: 'Wed 30 Dec 2026',
      end: 'Sat 2 Jan 2027',
    })
  })
  it('always puts spaces around the dash, since the start has a weekday', () => {
    expect(dateRangeSeparator(formatDateRange('2026-10-24', '2026-10-25', weekdays))).toBe(' – ')
  })
  it('leaves the plain form unchanged', () => {
    expect(formatDateRange('2026-10-24', '2026-10-25')).toEqual({ start: '24', end: '25 Oct 2026' })
  })
})

describe('dateRangeSeparator', () => {
  it('uses a tight dash for plain day numbers and a spaced one otherwise', () => {
    expect(dateRangeSeparator({ start: '2', end: '7 Dec 2026' })).toBe('–')
    expect(dateRangeSeparator({ start: '28 Nov', end: '3 Dec 2026' })).toBe(' – ')
    expect(dateRangeSeparator({ start: null, end: '19 Oct 2026' })).toBe('–')
  })
})

describe('eventProgress', () => {
  it('gives the day of a running event and its length', () => {
    expect(eventProgress('2026-12-03', '2026-12-07', day('2026-12-05'))).toEqual({ day: 3, total: 5 })
  })
})

describe('hasStarted', () => {
  const at = (hours: number, minutes: number) => new Date(2026, 11, 5, hours, minutes)
  it('uses the start time when there is one', () => {
    expect(hasStarted('09:30', at(9, 29))).toBe(false)
    expect(hasStarted('09:30', at(9, 30))).toBe(true)
  })
  it('falls back to 09:00 without a (valid) start time', () => {
    expect(hasStarted(null, at(8, 59))).toBe(false)
    expect(hasStarted(undefined, at(9, 0))).toBe(true)
    expect(hasStarted('soon', at(9, 0))).toBe(true)
  })
})
