import { describe, expect, it } from 'vitest'
import { finishedText, progressText, unitText } from './countdown-text'

describe('countdown text', () => {
  it('pluralises the unit', () => {
    expect(unitText(1)).toBe('day to go')
    expect(unitText(0)).toBe('days to go')
    expect(unitText(12)).toBe('days to go')
  })
  it('says how long ago an event finished', () => {
    expect(finishedText(1)).toBe('Finished yesterday')
    expect(finishedText(3)).toBe('Finished 3 days ago')
  })
  it('reads out the progress of a running event', () => {
    expect(progressText(2, 5)).toBe('Day 2 of 5')
  })
})
