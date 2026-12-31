/**
 * Favourite events: the ids of the events a visitor marked with the heart, kept on their own device.
 * Nothing is sent anywhere, and there is no account.
 */
import { useEffect, useState } from 'preact/hooks'
import { track } from './analytics'
import { eventTiming, type CalendarDate } from './countdown'

export const FAVOURITES_KEY = 'swim-events:favourites'
/** Sent on `window` when the favourites change. */
export const FAVOURITES_EVENT = 'swim-events:favourites'
/** A finished event stays on the list this many days. */
export const KEEP_FINISHED_DAYS = 30

export function parseFavourites(value: string | null): number[] {
  try {
    const ids = JSON.parse(value ?? '[]')
    return Array.isArray(ids) ? ids.filter((id) => Number.isInteger(id) && id > 0) : []
  } catch {
    return []
  }
}

export function readFavourites(): number[] {
  try {
    return parseFavourites(localStorage.getItem(FAVOURITES_KEY))
  } catch {
    return []
  }
}

function writeFavourites(ids: number[]): void {
  try {
    localStorage.setItem(FAVOURITES_KEY, JSON.stringify(ids))
  } catch {
    // no storage: the heart can't be kept
    return
  }
  window.dispatchEvent(new Event(FAVOURITES_EVENT))
}

/** Whether an event is recent enough to be a favourite: not finished more than 30 days ago. */
export function canFavourite(event: { dateStart: string; dateEnd: string }, today: CalendarDate): boolean {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  return timing.kind !== 'past' || timing.daysAgo <= KEEP_FINISHED_DAYS
}

/** Takes the events that finished more than 30 days ago off the saved list. */
export function dropOldFavourites(
  events: { id: number; dateStart: string; dateEnd: string }[],
  today: CalendarDate,
): void {
  const old = new Set(events.filter((event) => !canFavourite(event, today)).map((event) => event.id))
  const ids = readFavourites()
  if (ids.some((id) => old.has(id))) writeFavourites(ids.filter((id) => !old.has(id)))
}

export function toggleFavourite(event: { id: number; name: string }): void {
  const ids = readFavourites()
  const add = !ids.includes(event.id)
  writeFavourites(add ? [...ids, event.id] : ids.filter((id) => id !== event.id))
  track('favourite', { action: add ? 'add' : 'remove', event_id: event.id, event_name: event.name.trim() })
}

/** The favourites, or `null` before the browser has taken over: the built page knows nothing of them. */
export function useFavourites(): number[] | null {
  const [ids, setIds] = useState<number[] | null>(null)
  useEffect(() => {
    const update = () => setIds(readFavourites())
    update()
    window.addEventListener(FAVOURITES_EVENT, update)
    // changed in another tab
    window.addEventListener('storage', update)
    return () => {
      window.removeEventListener(FAVOURITES_EVENT, update)
      window.removeEventListener('storage', update)
    }
  }, [])
  return ids
}
