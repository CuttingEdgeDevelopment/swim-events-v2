import type { SwimEvent } from '../../lib/supabase'

/** The fields the event list reads. Astro writes an island's props into the page, so only these are passed. */
export type ListEvent = Pick<
  SwimEvent,
  | 'id'
  | 'name'
  | 'city'
  | 'country'
  | 'location'
  | 'dateStart'
  | 'dateEnd'
  | 'link'
  | 'course'
  | 'venue'
  | 'host'
  | 'startTime'
  | 'resultsLink'
  | 'ticketsLink'
  | 'price'
  | 'athletes'
  | 'federation'
  | 'series'
>

/** Drops the fields the list does not use, and the ones that are empty. */
export function toListEvent(event: SwimEvent): ListEvent {
  const { id, name, city, country, location, dateStart, dateEnd, link } = event
  const optional: Partial<ListEvent> = {}
  for (const key of ['course', 'venue', 'host', 'startTime', 'resultsLink', 'ticketsLink', 'price'] as const) {
    if (event[key]) Object.assign(optional, { [key]: event[key] })
  }
  if (event.athletes?.length) optional.athletes = event.athletes
  if (event.federation) optional.federation = event.federation
  if (event.series) optional.series = event.series
  return { id, name, city, country, location, dateStart, dateEnd, link, ...optional }
}
