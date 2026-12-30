import { describe, expect, it } from 'vitest'
import { onJourney, parseSaved } from './list-return'

const origin = 'https://swim-events.com'

describe('returning to the list', () => {
  it('counts the list and event pages as the same journey', () => {
    expect(onJourney(`${origin}/?country=SUI`, origin)).toBe(true)
    expect(onJourney(`${origin}/events/1/swiss-open`, origin)).toBe(true)
  })

  it('starts fresh from anywhere else', () => {
    expect(onJourney('', origin)).toBe(false)
    expect(onJourney(`${origin}/about/`, origin)).toBe(false)
    expect(onJourney('https://example.com/', origin)).toBe(false)
  })

  it('reads a saved list and refuses anything else', () => {
    expect(parseSaved('{"search":"?q=swiss","tab":"past"}')).toEqual({ search: '?q=swiss', tab: 'past' })
    expect(parseSaved('{"search":"//example.com","tab":"past"}')).toBeNull()
    expect(parseSaved('{"search":"","tab":"other"}')).toBeNull()
    expect(parseSaved('nonsense')).toBeNull()
    expect(parseSaved(null)).toBeNull()
  })
})
