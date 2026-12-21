import { h } from 'preact'
import { renderToString } from 'preact-render-to-string'
import { describe, expect, it } from 'vitest'
import { EventName } from './EventName'
import { EventPages } from './pages'
import type { ListEvent } from './types'

const event = { id: 17, name: 'Swiss Swim Open', link: 'https://example.com/open' } as ListEvent
const render = (pages: Set<number> | null, e = event) =>
  renderToString(h(EventPages.Provider, { value: pages }, h(EventName, { event: e })))

describe('EventName', () => {
  it('links to the event page in the same tab when it has one', () => {
    const html = render(new Set([17]))
    expect(html).toContain('href="/events/17/swiss-swim-open"')
    expect(html).not.toContain('target=')
  })
  it('is plain text until the page exists, even with a website', () => {
    expect(render(new Set([1]))).toBe('<span>Swiss Swim Open</span>')
  })
  it('links to the website in a new tab where no pages are provided (the embed)', () => {
    const html = render(null)
    expect(html).toContain('href="https://example.com/open"')
    expect(html).toContain('target="_blank"')
  })
  it('is plain text in the embed for an event without a website', () => {
    expect(render(null, { ...event, link: null })).toBe('<span>Swiss Swim Open</span>')
  })
})
