import { describe, expect, it } from 'vitest'
import { lostCase, lostEventId, lostPath } from './not-found'

describe('lostEventId', () => {
  it('reads the number of an event address', () => {
    expect(lostEventId('/events/175')).toBe(175)
    expect(lostEventId('/events/175/')).toBe(175)
    expect(lostEventId('/events/175/world-cup-stop-3')).toBe(175)
  })

  it('is null for any other address', () => {
    expect(lostEventId('/')).toBeNull()
    expect(lostEventId('/events')).toBeNull()
    expect(lostEventId('/events/abc')).toBeNull()
    expect(lostEventId('/events/12x')).toBeNull()
    expect(lostEventId('/about/events/12')).toBeNull()
  })
})

describe('lostCase', () => {
  const latest = [
    { id: 1, name: 'Swiss Open' },
    { id: 2, name: 'World Cup Stop 1' },
  ]

  it('is new when the latest list has the event, with its real name', () => {
    expect(lostCase(2, latest)).toEqual({ kind: 'new', id: 2, name: 'World Cup Stop 1' })
  })

  it('is gone when the number is below the newest one and the latest list does not have it', () => {
    expect(lostCase(3, [...latest, { id: 5, name: 'Last' }])).toEqual({ kind: 'gone' })
  })

  it('does not call a number above every listed one removed: it may never have existed', () => {
    expect(lostCase(99, latest)).toEqual({ kind: 'other' })
  })

  it('says nothing when the list is empty', () => {
    expect(lostCase(2, [])).toEqual({ kind: 'other' })
  })
})

describe('lostPath', () => {
  it('keeps the path and cuts it at 100 characters', () => {
    expect(lostPath('/events/9/x')).toBe('/events/9/x')
    expect(lostPath('/' + 'a'.repeat(200))).toHaveLength(100)
  })
})
