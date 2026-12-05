import { dateRangeSeparator, formatDateRange } from '../../lib/countdown'
import type { ListEvent } from './types'

/** "2–7 Dec 2026" as one or two `<time>` elements, each with its exact date for machines. */
export function EventDates({ event }: { event: ListEvent }) {
  const range = formatDateRange(event.dateStart, event.dateEnd)
  const end = <time dateTime={event.dateEnd.slice(0, 10)}>{range.end}</time>
  if (!range.start) return end
  return (
    <>
      <time dateTime={event.dateStart.slice(0, 10)}>{range.start}</time>
      {dateRangeSeparator(range)}
      {end}
    </>
  )
}
