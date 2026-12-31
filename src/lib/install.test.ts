import { describe, expect, it } from 'vitest'
import { appBarDue, type BarState } from './install'

const DAY = 24 * 60 * 60 * 1000
const now = Date.parse('2027-01-15T12:00:00Z')
const state: BarState = { standalone: false, installed: false, closedAt: null, ios: false, now }
const closed = (days: number) => String(now - days * DAY)

describe('appBarDue', () => {
  it('shows on a first visit', () => expect(appBarDue(state)).toBe(true))

  it('never shows in the installed app or once installed', () => {
    expect(appBarDue({ ...state, standalone: true })).toBe(false)
    expect(appBarDue({ ...state, installed: true })).toBe(false)
  })

  it('comes back 7 days after closing', () => {
    expect(appBarDue({ ...state, closedAt: closed(6.9) })).toBe(false)
    expect(appBarDue({ ...state, closedAt: closed(7) })).toBe(true)
  })

  it('waits 14 days on iPhone', () => {
    expect(appBarDue({ ...state, ios: true, closedAt: closed(13.9) })).toBe(false)
    expect(appBarDue({ ...state, ios: true, closedAt: closed(14) })).toBe(true)
  })

  it('ignores a stored value that is not a time', () => expect(appBarDue({ ...state, closedAt: 'x' })).toBe(true))

  // the inline script holds the function's own source
  it('works when rebuilt from its source', () => {
    const rebuilt = new Function(`return (${appBarDue.toString()})`)() as typeof appBarDue
    expect(rebuilt({ ...state, closedAt: closed(8) })).toBe(true)
  })
})
