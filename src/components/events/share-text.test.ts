import { describe, expect, it } from 'vitest'
import { parseCalendarDate } from '../../lib/countdown'
import { shareCountdown, shareMessage } from './share-text'
import type { ListEvent } from './types'

const event = (changes: Partial<ListEvent> = {}): ListEvent => ({
  id: 7,
  name: 'Geneva Swim Meet',
  city: 'Geneva',
  country: 'Switzerland',
  location: 'Geneva, Switzerland',
  dateStart: '2026-11-12',
  dateEnd: '2026-11-14',
  link: null,
  ...changes,
})
const day = (iso: string) => parseCalendarDate(iso)
const morning = new Date(2026, 10, 12, 7, 0)
const afternoon = new Date(2026, 10, 12, 15, 0)

describe('shareCountdown', () => {
  it('counts the days to go, with "tomorrow" for one', () => {
    expect(shareCountdown(event(), day('2026-11-07'), morning)).toBe('Starts in 5 days')
    expect(shareCountdown(event(), day('2026-11-11'), morning)).toBe('Starts tomorrow')
  })
  it('says "Starts today" until the start time has passed, then "Happening now"', () => {
    expect(shareCountdown(event(), day('2026-11-12'), morning)).toBe('Starts today')
    expect(shareCountdown(event(), day('2026-11-12'), afternoon)).toBe('Happening now')
    expect(shareCountdown(event({ startTime: '16:00' }), day('2026-11-12'), afternoon)).toBe('Starts today')
  })
  it('says "Happening now" on later days and nothing once it is over', () => {
    expect(shareCountdown(event(), day('2026-11-13'), morning)).toBe('Happening now')
    expect(shareCountdown(event(), day('2026-11-15'), morning)).toBe('')
  })
})

describe('shareMessage', () => {
  it('has the name, place and countdown with the dates, then a call to add it to the calendar', () => {
    expect(shareMessage(event(), day('2026-11-07'), morning)).toBe(
      'Geneva Swim Meet\n📍 Geneva\n⏳ Starts in 5 days (12–14 Nov 2026)\n\n📅 Add it to your calendar:',
    )
  })
  it('has just the name, place and dates for a past event', () => {
    expect(shareMessage(event(), day('2026-11-20'), morning)).toBe('Geneva Swim Meet\n📍 Geneva\n12–14 Nov 2026')
  })
})
