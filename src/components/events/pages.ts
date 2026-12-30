import { createContext } from 'preact'
import { eventPath } from '../../lib/event-path'

/**
 * The events that have their own page. The page is built with the site, so an event approved since the last
 * build has none until the next (nightly) build. The home page provides the numbers of the events it was built
 * with; where nothing is provided (the embed), no page is meant and links go to each event's own website.
 */
export const EventPages = createContext<ReadonlySet<number> | null>(null)

/** True where event links leave the page they are shown on (the embed, in a frame on another site). */
export const LinksInNewTab = createContext(false)

/** The path of the event's page, or null when it has none (yet) or no pages are provided. */
export function pagePath(event: { id: number; name: string }, pages: ReadonlySet<number> | null): string | null {
  return pages?.has(event.id) ? eventPath(event) : null
}
