import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { eventProgress, eventTiming, hasStarted, type CalendarDate } from '../../lib/countdown'
import { COUNTDOWN_TEXT, progressText, unitText } from '../../lib/countdown-text'
import { parseLocation } from '../../lib/locations'
import { EventDates } from './EventDates'
import { EventDetails, hasDetails } from './EventDetails'
import { EventName } from './EventName'
import { Flag } from './Flag'
import { Icon } from './Icon'
import { PlaceText } from './Place'
import type { ListEvent } from './types'

/** `list`: a card in the Upcoming list. `live`: a running event under "Happening now". `next`: "Next up". */
export type CardMode = 'list' | 'live' | 'next'

/** The number at the top left: days to go for an upcoming event, "2 / 5 days" for a running one. */
function Count({ event, today, mode }: { event: ListEvent; today: CalendarDate; mode: CardMode }) {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  if (mode === 'live') {
    const { day, total } = eventProgress(event.dateStart, event.dateEnd, today)
    // One-day meets only show the pill, "1 / 1 days" says nothing
    if (total < 2) return <span />
    return (
      <p class="ev-card__progress">
        <span aria-hidden="true">
          <span class="ev-card__progress-number">{day}</span> / <span>{total}</span> days
        </span>
        <span class="sr-only">{progressText(day, total)}</span>
      </p>
    )
  }
  if (timing.kind !== 'upcoming') return <span />
  return (
    <p class="ev-card__countdown">
      <span class="ev-card__number">{timing.daysToGo}</span>{' '}
      <span class="ev-card__unit">{unitText(timing.daysToGo)}</span>
    </p>
  )
}

/** The pill at the top right: "Ongoing" or "Starts today" on running events, "Tomorrow" the day before. */
function Pill({ event, today, mode }: { event: ListEvent; today: CalendarDate; mode: CardMode }) {
  const timing = eventTiming(event.dateStart, event.dateEnd, today)
  if (mode === 'live') {
    // An event that starts today counts as ongoing once its start time (9:00 when unknown) has passed
    const startsToday = timing.kind === 'today' && !hasStarted(event.startTime)
    return startsToday ? (
      <span class="badge badge--info">
        <Icon name="rocket" /> Starts today
      </span>
    ) : (
      <span class="badge badge--live">
        <Icon name="flame" /> Ongoing
      </span>
    )
  }
  if (timing.kind === 'today') {
    return (
      <span class="badge badge--info">
        <Icon name="rocket" /> Starts today
      </span>
    )
  }
  if (timing.kind === 'upcoming' && timing.daysToGo === 1) {
    return <span class="badge badge--info">{COUNTDOWN_TEXT.tomorrow}</span>
  }
  return null
}

/**
 * The card itself, for the site (EventCard.tsx) and the embed: countdown on the left, a pill on the right, the
 * name, place and dates, then "More details" (course, venue, host, tags, price) on the left and `actions` on the
 * right. Kept apart from EventCard so the embed doesn't load the calendar and share buttons.
 */
export function CardFrame({
  event,
  today,
  mode = 'list',
  level,
  countdown,
  actions,
  idPrefix = '',
}: {
  event: ListEvent
  today: CalendarDate
  mode?: CardMode
  /** The name's heading level, where the default doesn't fit the page around it. */
  level?: 'h3' | 'h4'
  /** Shown instead of the number at the top left. */
  countdown?: ComponentChildren
  actions: ComponentChildren
  /** Keeps the ids apart where an event is in the page twice (the Favourites tab). */
  idPrefix?: string
}) {
  const [open, setOpen] = useState(false)
  const code = parseLocation(event)?.code
  const expandable = hasDetails(event)
  const Heading = level ?? (mode === 'list' ? 'h4' : 'h3')
  const detailsId = `${idPrefix}event-details-${event.id}`
  const classes = [
    'ev-card',
    mode !== 'list' && 'ev-card--featured',
    mode === 'live' && 'ev-card--live',
    open && 'ev-card--open',
  ]

  return (
    <li
      class={classes.filter(Boolean).join(' ')}
      id={`${idPrefix}event-${event.id}`}
      data-event-id={event.id}
      data-event-name={event.name}
    >
      <div class="ev-card__top">
        {countdown ?? <Count event={event} today={today} mode={mode} />}
        <Pill event={event} today={today} mode={mode} />
      </div>
      <Heading class="ev-card__name">
        <EventName event={event} />
      </Heading>
      <p class="ev-card__place">
        {code && <Flag code={code} />}
        <PlaceText event={event} />
      </p>
      <p class="ev-card__dates">
        <EventDates event={event} />
      </p>
      {expandable && (
        <div id={detailsId} class="ev-card__details" hidden={!open}>
          <EventDetails event={event} featured={mode !== 'list'} />
        </div>
      )}
      <div class="ev-card__bar">
        {expandable ? (
          <button
            type="button"
            class="ev-card__more"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Less details' : 'More details'}
            <span class="sr-only"> for {event.name}</span>
            <Icon name="chevron" />
          </button>
        ) : (
          <span />
        )}
        {actions}
      </div>
    </li>
  )
}
