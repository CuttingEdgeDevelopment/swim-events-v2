import { describe, expect, it } from 'vitest'
import { canFavourite, parseFavourites } from './favourites'
import { parseCalendarDate } from './countdown'

describe('parseFavourites', () => {
  it('keeps only event ids', () => {
    expect(parseFavourites('[3, "4", -1, 1.5, 7]')).toEqual([3, 7])
  })

  it('reads a missing or broken list as empty', () => {
    for (const value of [null, '{', '{"a":1}', 'null']) expect(parseFavourites(value)).toEqual([])
  })
})

describe('canFavourite', () => {
  const event = { dateStart: '2027-01-02', dateEnd: '2027-01-03' }

  it('keeps a finished event for 30 days', () => {
    expect(canFavourite(event, parseCalendarDate('2027-01-01'))).toBe(true)
    expect(canFavourite(event, parseCalendarDate('2027-02-02'))).toBe(true)
    expect(canFavourite(event, parseCalendarDate('2027-02-03'))).toBe(false)
  })
})
