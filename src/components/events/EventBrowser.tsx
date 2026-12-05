import '../../styles/event-list.scss'
import { useEffect, useState } from 'preact/hooks'
import { eventTiming, localToday, type CalendarDate } from '../../lib/countdown'
import { fetchEvents } from '../../lib/supabase'
import { UpcomingList } from './UpcomingList'
import { toListEvent, type ListEvent } from './types'

type Props = {
  /** The events as of the build. */
  events: ListEvent[]
  /** The build's date (in Zurich), so the browser first renders what the server did. */
  today: CalendarDate
}

/**
 * The event list. Rendered to HTML at build time from the build's events and date, then, once in
 * the browser, it switches to the visitor's own date and to the latest events.
 */
export function EventBrowser(props: Props) {
  const [events, setEvents] = useState(props.events)
  const [today, setToday] = useState(props.today)

  useEffect(() => {
    setToday(localToday())
    fetchEvents()
      .then((latest) => setEvents(latest.map(toListEvent)))
      // The list from the build stays when the latest events can't be loaded
      .catch(() => undefined)
  }, [])

  const upcoming = events.filter((event) => eventTiming(event.dateStart, event.dateEnd, today).kind === 'upcoming')
  return <UpcomingList events={upcoming} today={today} />
}
