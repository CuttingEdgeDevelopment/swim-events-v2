import { describe, expect, it } from 'vitest'
import type { SwimEvent } from '../../lib/supabase'
import { toListEvent } from './types'

const base: SwimEvent = { id: 1, name: 'Meet', dateStart: '2026-12-12', dateEnd: '2026-12-13', link: null }

describe('toListEvent', () => {
  it('keeps the fields the list reads', () => {
    expect(toListEvent({ ...base, city: 'Basel', country: 'SUI', course: 'SCM', price: 'Free' })).toEqual({
      ...base,
      city: 'Basel',
      country: 'SUI',
      course: 'SCM',
      price: 'Free',
    })
  })
  it('drops empty optional fields and fields the list does not use', () => {
    const result = toListEvent({ ...base, venue: null, host: '', athletes: [], series: null, type: 'camp' })
    expect(Object.keys(result).sort()).toEqual(
      ['city', 'country', 'dateEnd', 'dateStart', 'id', 'link', 'location', 'name'].sort(),
    )
  })
})
