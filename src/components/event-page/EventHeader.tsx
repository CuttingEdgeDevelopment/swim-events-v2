import { useEffect, useState } from 'preact/hooks'
import { eventProgress, eventTiming, localToday, type CalendarDate } from '../../lib/countdown'
import { finishedText } from '../../lib/countdown-text'
import { pageStatus, STATUS_TEXT } from '../../lib/event-page'
import { countdownParts, startMoment } from '../embed/model'
import { EventDates } from '../events/EventDates'
import { Flag } from '../events/Flag'
import { Icon } from '../events/Icon'
import { PlaceText } from '../events/Place'
import type { ListEvent } from '../events/types'
import { parseLocation } from '../../lib/locations'

/** How often the countdown is looked at again: often enough for exact minutes, without a timer per second. */
const TICK_MS = 15_000

const UNITS = { days: ['day', 'days'], hours: ['hour', 'hours'], minutes: ['minute', 'minutes'] } as const

/** The countdown line under the dates: days, hours and minutes to the start, the day of a running event, or when it ended. */
function Countdown({ event, today, now }: { event: ListEvent; today: CalendarDate; now: Date }) {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  const started = timing.kind === 'ongoing' || (timing.kind === 'today' && pageStatus(event, today, now) === 'ongoing')

  if (timing.kind === 'past') {
    const [first, ...rest] = finishedText(timing.daysAgo).split(' ')
    return (
      <p class="event-count event-count--text">
        <strong class="event-count__number">{first}</strong> {rest.join(' ')}
      </p>
    )
  }
  if (started) {
    const { day, total } = eventProgress(event.dateStart, event.dateEnd, today)
    return (
      <p class="event-count event-count--text">
        <strong class="event-count__number">Day {day}</strong> of {total}
      </p>
    )
  }
  const parts = countdownParts(startMoment(event), now)
  return (
    <p class="event-count">
      {(['days', 'hours', 'minutes'] as const).map((key) => (
        <span class="event-count__part" key={key}>
          <span class="event-count__number">
            {key === 'days' ? String(parts[key]) : String(parts[key]).padStart(2, '0')}
          </span>
          <span class="event-count__unit">{UNITS[key][parts[key] === 1 ? 0 : 1]}</span>
        </span>
      ))}
    </p>
  )
}

/**
 * The top of an event's page: the pill, name, place, dates and the countdown. Astro builds it from the build's
 * date and clock; in the browser it takes over with the visitor's own and counts on, as the list does.
 */
export function EventHeader({
  event,
  today: builtToday,
  builtAt,
}: {
  event: ListEvent
  today: CalendarDate
  builtAt: number
}) {
  const [now, setNow] = useState(() => new Date(builtAt))
  const [today, setToday] = useState(builtToday)
  const code = parseLocation(event)?.code

  useEffect(() => {
    const tick = () => {
      const current = new Date()
      setNow(current)
      setToday(localToday(current))
    }
    tick()
    const timer = setInterval(tick, TICK_MS)
    return () => clearInterval(timer)
  }, [])

  const status = pageStatus(event, today, now)
  return (
    <header class="event-head">
      <div class="event-head__pills">
        {status && (
          <span
            class={`badge ${status === 'ongoing' ? 'badge--live' : status === 'ended' ? 'badge--ended' : 'badge--info'}`}
          >
            {status === 'today' && <Icon name="rocket" />}
            {STATUS_TEXT[status]}
          </span>
        )}
      </div>
      <h1>{event.name}</h1>
      <p class="event-head__place">
        {code && <Flag code={code} />}
        <PlaceText event={event} />
      </p>
      <p class="event-head__dates">
        <EventDates event={event} />
      </p>
      <Countdown event={event} today={today} now={now} />
    </header>
  )
}
