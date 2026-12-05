import { describe, expect, it } from 'vitest'
import { listLocation, parseLocation, shortLocation } from './locations'

describe('locations', () => {
  it('reads city and country columns', () => {
    expect(parseLocation({ city: 'Basel', country: 'SUI' })).toEqual({ city: 'Basel', code: 'SUI', country: 'Switzerland' })
  })
  it('reads the older "City (IOC)" form', () => {
    expect(parseLocation({ location: 'Bern (SUI)' })).toMatchObject({ city: 'Bern', code: 'SUI' })
  })
  it('reads the legacy World Aquatics form', () => {
    expect(parseLocation({ location: 'HUN, Hungary, Budapest' })).toMatchObject({ city: 'Budapest', code: 'HUN' })
  })
  it('returns null when it cannot tell, and shows the stored text', () => {
    expect(parseLocation({ city: 'Somewhere' })).toBeNull()
    expect(listLocation({ city: 'Somewhere' })).toBe('Somewhere')
    expect(shortLocation({ city: 'Somewhere' })).toBe('Somewhere')
  })
  it('formats for lists and featured cards', () => {
    expect(listLocation({ city: 'Basel', country: 'SUI' })).toBe('Basel, Switzerland')
    expect(shortLocation({ city: 'Basel', country: 'SUI' })).toBe('Basel (SUI)')
  })
})
