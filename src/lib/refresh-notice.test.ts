import { describe, expect, it } from 'vitest'
import { closeNotice, loadFailed, noticeLine } from './refresh-notice'

describe('refresh notice', () => {
  it('opens on a first failure', () => {
    expect(loadFailed(null, false)).toEqual({ stage: 'first', closed: false })
  })

  it('asks to wait once the visitor’s own retry fails', () => {
    expect(loadFailed(loadFailed(null, false), true)).toEqual({ stage: 'second', closed: false })
  })

  it('stays closed when an automatic retry fails', () => {
    const closed = closeNotice(loadFailed(null, false))
    expect(loadFailed(closed, false)).toEqual({ stage: 'first', closed: true })
  })

  it('opens again for a retry from the line', () => {
    expect(loadFailed(closeNotice(loadFailed(null, false)), true)).toEqual({ stage: 'second', closed: false })
  })

  it('says how old the list is, if it ever loaded', () => {
    expect(noticeLine('10:00')).toBe('Couldn’t refresh. Showing the list from 10:00.')
    expect(noticeLine('')).toBe('Couldn’t refresh. Showing the last saved list.')
  })
})
