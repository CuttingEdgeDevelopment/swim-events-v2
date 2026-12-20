import { describe, expect, it } from 'vitest'
import { eventPath, eventSlug, MAX_SLUG_LENGTH } from './event-path'

describe('eventSlug', () => {
  it('lower-cases and joins the words with dashes', () => {
    expect(eventSlug('Swiss Swim Open')).toBe('swiss-swim-open')
  })
  it('removes accents and writes ß as ss', () => {
    expect(eventSlug('Zürich Meeting')).toBe('zurich-meeting')
    expect(eventSlug('Étape à Genève')).toBe('etape-a-geneve')
    expect(eventSlug('Große Preis')).toBe('grosse-preis')
  })
  it('turns symbols and repeated separators into a single dash and trims the ends', () => {
    expect(eventSlug('  ISL: All-Star Match!! (2026) ')).toBe('isl-all-star-match-2026')
    expect(eventSlug('Swim & Run / Open')).toBe('swim-run-open')
  })
  it('falls back to "event" when nothing usable is left', () => {
    expect(eventSlug('全国大会')).toBe('event')
    expect(eventSlug('!!!')).toBe('event')
    expect(eventSlug('')).toBe('event')
  })
  it('leaves names up to the limit whole', () => {
    const name = 'a'.repeat(MAX_SLUG_LENGTH)
    expect(eventSlug(name)).toBe(name)
  })
  it('cuts a longer name at a whole word', () => {
    const words = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ')
    const slug = eventSlug(words)
    expect(slug.length).toBeLessThanOrEqual(MAX_SLUG_LENGTH)
    expect(slug.endsWith('-')).toBe(false)
    expect(words.toLowerCase().replace(/ /g, '-').startsWith(slug)).toBe(true)
    expect(slug.split('-').every((part) => /^word\d+$/.test(part))).toBe(true)
  })
  it('cuts one very long word at the limit', () => {
    expect(eventSlug('x'.repeat(300))).toBe('x'.repeat(MAX_SLUG_LENGTH))
  })
})

describe('eventPath', () => {
  it('puts the number first and the name after it', () => {
    expect(eventPath({ id: 17, name: 'Swiss Swim Open' })).toBe('/events/17/swiss-swim-open')
  })
  it('always gives the same address for the same event', () => {
    const event = { id: 17, name: 'Swiss Swim Open' }
    expect(eventPath(event)).toBe(eventPath({ ...event }))
  })
  it('keeps the number when the event is renamed, so the old address still finds it', () => {
    const before = eventPath({ id: 17, name: 'Swiss Swim Open' })
    const after = eventPath({ id: 17, name: 'Swiss Swim Open 2027' })
    expect(after).not.toBe(before)
    expect(after.split('/')[2]).toBe(before.split('/')[2])
  })
})
