import { describe, expect, it } from 'vitest'
import { offlineText, parseList } from './offline'

const events = [{ id: 1, name: 'Swiss Open', dateStart: '2027-02-06', dateEnd: '2027-02-07', link: null }]

describe('parseList', () => {
  it('reads a saved list', () => {
    expect(parseList(JSON.stringify({ v: 1, at: 5, events }))).toEqual({ at: 5, events })
  })

  it('ignores a copy that is missing, broken, empty or of another version', () => {
    for (const value of [null, '{', JSON.stringify({ v: 0, at: 5, events }), JSON.stringify({ v: 1, at: 5 })]) {
      expect(parseList(value)).toBeNull()
    }
    expect(parseList(JSON.stringify({ v: 1, at: 5, events: [] }))).toBeNull()
  })
})

describe('offlineText', () => {
  it('names the day and time of the list', () => {
    expect(offlineText(new Date(2027, 0, 2, 9, 5).getTime())).toBe('You’re offline. List from Sat 2 Jan, 09:05.')
  })

  it('says only that it is offline when there is no list', () => expect(offlineText(null)).toBe('You’re offline.'))
})
