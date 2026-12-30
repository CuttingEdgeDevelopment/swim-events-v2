import { describe, expect, it } from 'vitest'
import { LAP_MS, swimmerFrame } from './swimmer'

describe('swimmer', () => {
  const mirrored = (lap: number) => swimmerFrame(lap * LAP_MS + 100).includes('scale(-1 1)')

  it('swims every other lap back', () => {
    expect([0, 1, 2, 3].map(mirrored)).toEqual([false, true, false, true])
  })

  it('starts over after the medley', () => {
    expect(swimmerFrame(4 * LAP_MS + 100)).toBe(swimmerFrame(100))
  })

  it('draws a finite frame in every stroke', () => {
    for (let ms = 0; ms < 4 * LAP_MS; ms += 275) expect(swimmerFrame(ms)).not.toMatch(/NaN|undefined/)
  })
})
