import { listLocation, parseLocation, shortLocation } from '../../lib/locations'
import type { ListEvent } from './types'

/**
 * The place as the lists show it: "Basel (SUI)". Screen readers get "Basel, Switzerland" instead,
 * since "S U I" says little. A place that can't be parsed is shown exactly as stored.
 */
export function PlaceText({ event }: { event: Pick<ListEvent, 'city' | 'country' | 'location'> }) {
  if (!parseLocation(event)) return <>{listLocation(event)}</>
  return (
    <>
      <span aria-hidden="true">{shortLocation(event)}</span>
      <span class="sr-only">{listLocation(event)}</span>
    </>
  )
}
