import { describe, expect, it } from 'vitest'
import { hasDetails } from './EventDetails'
import type { ListEvent } from './types'

const plain = { id: 1, name: 'Plain Meet', dateStart: '2026-12-12', dateEnd: '2026-12-12' } as ListEvent

describe('hasDetails', () => {
  it('is false for an event with nothing beyond name, place and dates', () => {
    expect(hasDetails(plain)).toBe(false)
  })

  it.each([
    ['course', { course: 'LCM' }],
    ['venue', { venue: 'Arena' }],
    ['host', { host: 'Club' }],
    ['federation', { federation: { abbreviation: 'LEN', name: 'European Aquatics' } }],
    ['series', { series: { name: 'World Cup' } }],
    ['athletes', { athletes: ['Anna'] }],
    ['price', { price: '£50.00' }],
    ['tickets link', { ticketsLink: 'https://example.com/tickets' }],
    ['results link', { resultsLink: 'https://example.com/results' }],
  ])('is true with a %s', (_name, extra) => {
    expect(hasDetails({ ...plain, ...extra } as ListEvent)).toBe(true)
  })

  it('ignores an empty athletes list', () => {
    expect(hasDetails({ ...plain, athletes: [] } as ListEvent)).toBe(false)
  })
})
