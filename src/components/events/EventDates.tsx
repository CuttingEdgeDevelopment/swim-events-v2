import { formatDateRange } from '../../lib/countdown'
import type { ListEvent } from './types'

/** Spaces that can't wrap, so one date never breaks in two lines. */
function noBreaks(text: string): string {
  return text.replaceAll(' ', '\u00a0')
}

/** "Sat 24 – Sun 25 Oct 2026" as one or two `<time>` elements, each with its exact date for machines. */
export function EventDates({ event }: { event: ListEvent }) {
  const range = formatDateRange(event.dateStart, event.dateEnd, { weekdays: true })
  const end = <time dateTime={event.dateEnd.slice(0, 10)}>{noBreaks(range.end)}</time>
  if (!range.start) return end
  return (
    <>
      <time dateTime={event.dateStart.slice(0, 10)}>{noBreaks(range.start)}</time>
      {/* The dash stays with the first date, so a long range breaks after it, never inside a date */}
      {'\u00a0– '}
      {end}
    </>
  )
}
