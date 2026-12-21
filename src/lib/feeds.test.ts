import { describe, expect, it } from 'vitest'
import { eventsIcs, eventsJson } from './feeds'
import type { SwimEvent } from './supabase'

const event = {
  id: 17,
  name: 'Swiss Swim Open',
  city: 'Basel',
  country: 'SUI',
  dateStart: '2027-01-10',
  dateEnd: '2027-01-11',
  link: 'https://example.com/open',
} as SwimEvent

describe('feeds', () => {
  it('JSON: url is the event page and website the official site', () => {
    const [entry] = JSON.parse(eventsJson([event], '2026-12-21', '2026-12-21T00:00:00Z')).events
    expect(entry.url).toBe('https://swim-events.com/events/17/swiss-swim-open')
    expect(entry.website).toBe('https://example.com/open')
  })

  it('calendar: URL is the event page and the website is in the notes', () => {
    const ics = eventsIcs([event], '2026-12-21', new Date('2026-12-21T00:00:00Z')).replace(/\r\n /g, '')
    expect(ics).toContain('URL:https://swim-events.com/events/17/swiss-swim-open')
    expect(ics).toContain('DESCRIPTION:Website: https://example.com/open')
  })

  it('calendar: an event without a website has the page and no website line', () => {
    const ics = eventsIcs([{ ...event, link: '' }], '2026-12-21', new Date('2026-12-21T00:00:00Z'))
    expect(ics).toContain('URL:https://swim-events.com/events/17/swiss-swim-open')
    expect(ics).not.toContain('Website:')
  })
})
