import type { SwimEvent } from './supabase'

/** What the 404 page knows about the address: an event that has no page yet, one that is gone, or neither. */
export type Lost = { kind: 'new'; id: number; name: string } | { kind: 'gone' } | { kind: 'other' }

/**
 * The event number of an address under /events/ (`/events/175`, `/events/175/some-name`), or null for any other
 * address. Event pages exist for every event in the build, so such an address only reaches the 404 page when the
 * event is newer than the build, or no longer exists.
 */
export function lostEventId(pathname: string): number | null {
  const match = /^\/events\/(\d{1,9})(?:\/|$)/.exec(pathname)
  return match ? Number(match[1]) : null
}

/**
 * Tells the two cases of an event address apart with the latest list: the event is in it (approved after the last
 * build, so its page comes with the next one) or it is not (removed). Numbers are handed out in order, so a number
 * above every number in the list may never have existed: that is not said to be removed. An empty list can't be
 * trusted, so it says nothing.
 */
export function lostCase(id: number, latest: Pick<SwimEvent, 'id' | 'name'>[]): Lost {
  if (latest.length === 0) return { kind: 'other' }
  const found = latest.find((event) => event.id === id)
  if (found) return { kind: 'new', id, name: found.name }
  return id < Math.max(...latest.map((event) => event.id)) ? { kind: 'gone' } : { kind: 'other' }
}

/** The address for the event count: the path only (no query or hash), short enough to stay readable. */
export function lostPath(pathname: string): string {
  return pathname.slice(0, 100)
}
