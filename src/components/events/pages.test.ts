import { describe, expect, it } from 'vitest'
import { pagePath } from './pages'

const event = { id: 17, name: 'Swiss Swim Open' }

describe('pagePath', () => {
  it('gives the page address of an event that has a page', () => {
    expect(pagePath(event, new Set([17, 18]))).toBe('/events/17/swiss-swim-open')
  })
  it('gives none for an event approved after the build', () => {
    expect(pagePath(event, new Set([1, 2]))).toBeNull()
  })
  it('gives none where no pages are provided', () => {
    expect(pagePath(event, null)).toBeNull()
  })
})
