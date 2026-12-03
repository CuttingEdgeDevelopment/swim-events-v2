/**
 * The parts every event card shares, wherever it is shown: the name (linked to the event's
 * website), the place with its flag, and the dates. Used by the home page (src/scripts/events.ts,
 * in the browser and at build time) and by the embed widget (src/scripts/embed.ts), so a new
 * event field only needs adding here.
 */
import { dateRangeSeparator, formatDateRange } from './countdown'
import { flagUrl, parseLocation } from './locations'
import { labelEvent } from './analytics'
import type { SwimEvent } from './supabase'

export function field<T extends HTMLElement = HTMLElement>(root: ParentNode, name: string): T {
  return root.querySelector<T>(`[data-field="${name}"]`)!
}

/**
 * The event name, as a link to the event website when there is one. Without a website the
 * template's empty link is removed, so no card carries a link without an address.
 */
export function fillName(root: ParentNode, event: SwimEvent): void {
  const name = field(root, 'name')
  const link = field<HTMLAnchorElement>(root, 'link')
  if (!event.link) {
    name.textContent = event.name
    link?.remove()
    return
  }

  const hint = document.createElement('span')
  hint.className = 'sr-only'
  hint.textContent = ' (opens in new tab)'
  link.href = event.link
  link.dataset.track = 'official_link'
  labelEvent(link, event)
  link.replaceChildren(event.name, hint)
  link.hidden = false
  name.remove()
}

/** A decorative round flag; the country is always named in the text next to it. */
export function flagImage(code: string): HTMLImageElement | null {
  const src = flagUrl(code)
  if (!src) return null

  const image = document.createElement('img')
  image.className = 'flag'
  image.setAttribute('src', src)
  image.setAttribute('alt', '')
  image.setAttribute('width', '18')
  image.setAttribute('height', '18')
  image.setAttribute('decoding', 'async')
  image.setAttribute('loading', 'lazy')
  image.addEventListener('error', () => image.remove())
  return image
}

/** The place text with the country's flag in front of it, when there is one. */
export function fillPlace(container: HTMLElement, event: SwimEvent, text: string): void {
  const code = parseLocation(event)?.code
  const flag = code ? flagImage(code) : null
  container.replaceChildren(...(flag ? [flag] : []), text)
}

/** "2–7 Dec 2026" as one or two `<time>` elements, each with its exact date for machines. */
export function fillDates(container: HTMLElement, event: SwimEvent): void {
  const range = formatDateRange(event.dateStart, event.dateEnd)
  const end = document.createElement('time')
  end.setAttribute('datetime', event.dateEnd.slice(0, 10))
  end.textContent = range.end

  if (!range.start) {
    container.replaceChildren(end)
    return
  }

  const start = document.createElement('time')
  start.setAttribute('datetime', event.dateStart.slice(0, 10))
  start.textContent = range.start
  container.replaceChildren(start, dateRangeSeparator(range), end)
}

// Lucide icons (lucide.dev, ISC licence), the same set the Astro templates use through astro-icon
const ICONS = {
  pool: '<g><path d="M19 5a2 2 0 0 0-2 2v11"/><path d="M2 18c.6.5 1.2 1 2.5 1c2.5 0 2.5-2 5-2c2.6 0 2.4 2 5 2c2.5 0 2.5-2 5-2c1.3 0 1.9.5 2.5 1M7 13h10M7 9h10"/><path d="M9 5a2 2 0 0 0-2 2v11"/></g>',
  openWater: '<path d="M2 12q2.5 2 5 0t5 0t5 0t5 0M2 19q2.5 2 5 0t5 0t5 0t5 0M2 5q2.5 2 5 0t5 0t5 0t5 0"/>',
  ticket:
    '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Zm11-4v2m0 10v2m0-8v2"/>',
} as const

/** A decorative icon. `name` is one of the fixed ones above, never text from an event. */
function icon(name: keyof typeof ICONS): HTMLSpanElement {
  const wrapper = document.createElement('span')
  wrapper.className = 'event-detail__icon'
  wrapper.innerHTML = `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`
  return wrapper
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag)
  node.className = className
  if (text) node.textContent = text
  return node
}

function externalLink(href: string, className: string, text: string) {
  const link = element('a', className)
  link.href = href
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  const hint = element('span', 'sr-only', ' (opens in new tab)')
  link.append(text, hint)
  return link
}

/**
 * The optional details under the dates: course and venue, host, the governing body, series and
 * featured athletes as tags, and the price (linked to the tickets page) and results link. Only what is
 * filled in shows; with nothing to show the container is removed, so a plain event looks as before.
 */
export function fillDetails(root: ParentNode, event: SwimEvent): void {
  const container = root.querySelector<HTMLElement>('[data-field="details"]')
  if (!container) return

  const rows: HTMLElement[] = []

  const where = [event.course, event.venue].filter(Boolean).join(' · ')
  if (where) {
    const row = element('p', 'event-detail')
    if (event.course) row.append(icon(event.course === 'OW' ? 'openWater' : 'pool'))
    row.append(where)
    rows.push(row)
  }

  if (event.host) rows.push(element('p', 'event-detail', `Hosted by ${event.host}`))

  const tags = element('ul', 'event-tags')
  const addTag = (tag: HTMLElement) => {
    const item = document.createElement('li')
    item.append(tag)
    tags.append(item)
  }
  if (event.federation) {
    const label = element('span', 'event-tag event-tag--body', event.federation.abbreviation)
    label.title = event.federation.name
    // the abbreviation alone says little to a screen reader
    label.setAttribute('aria-label', event.federation.name)
    addTag(label)
  }
  if (event.series) addTag(element('span', 'event-tag event-tag--series', event.series.name))
  for (const athlete of event.athletes ?? []) addTag(element('span', 'event-tag', athlete))
  if (tags.children.length) rows.push(tags)

  const links = element('div', 'event-links')
  if (event.price) {
    if (event.ticketsLink) {
      const link = externalLink(event.ticketsLink, 'event-links__item', event.price)
      link.prepend(icon('ticket'))
      links.append(link)
    } else {
      links.append(element('span', 'event-links__item', event.price))
    }
  } else if (event.ticketsLink) {
    const link = externalLink(event.ticketsLink, 'event-links__item', 'Tickets')
    link.prepend(icon('ticket'))
    links.append(link)
  }
  if (event.resultsLink) links.append(externalLink(event.resultsLink, 'event-links__item', 'Results'))
  if (links.children.length) rows.push(links)

  if (rows.length) container.replaceChildren(...rows)
  else container.remove()
}
