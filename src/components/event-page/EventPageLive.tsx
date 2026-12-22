import { useEffect, useState } from 'preact/hooks'
import { autoRefresh } from '../../lib/auto-refresh'
import type { CalendarDate } from '../../lib/countdown'
import { correctedPath, eventFacts, hasEventLinks, latestFor, type PageEvent } from '../../lib/event-page'
import { fetchEvents } from '../../lib/supabase'
import { EventButtons } from './EventButtons'
import { EventHeader } from './EventHeader'

/** The Details list: course, venue, host and the rest, and the featured athletes as tags. Empty rows are left out. */
function Details({ event }: { event: PageEvent }) {
  const facts = eventFacts(event)
  const athletes = event.athletes ?? []
  if (facts.length === 0 && athletes.length === 0) return null
  return (
    <section aria-labelledby="details-heading">
      <h2 id="details-heading">Details</h2>
      <dl class="event-facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
        {athletes.length > 0 && (
          <div>
            <dt>Athletes</dt>
            <dd>
              <ul class="event-tags">
                {athletes.map((athlete) => (
                  <li key={athlete}>
                    <span class="event-tag">{athlete}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}

/**
 * The part of an event's page that can change after the build: name, place, dates, countdown, buttons and
 * details. Astro builds it from the build's event; in the browser it asks the events function for the latest
 * ones, as the home page does (on opening, then every 2 hours, or when the page comes back into view after an
 * hour), and shows what changed. If the event is no longer in the list it says so. A failed load changes nothing.
 */
export function EventPageLive({
  event: built,
  today,
  builtAt,
  path,
}: {
  event: PageEvent
  today: CalendarDate
  builtAt: number
  path: string
}) {
  const [event, setEvent] = useState(built)
  const [gone, setGone] = useState(false)

  // A wrong or old name after the number shows the right address in the bar, without reloading
  useEffect(() => {
    const right = correctedPath(location.pathname, path)
    if (right) history.replaceState(history.state, '', `${right}${location.search}${location.hash}`)
  }, [path])

  useEffect(
    () =>
      autoRefresh(async () => {
        try {
          const latest = latestFor(built.id, await fetchEvents())
          if (latest === undefined) return false
          setGone(latest === null)
          if (latest) setEvent(latest)
          return true
        } catch (error) {
          // the page stays as built
          console.error('Error fetching events:', error)
          return false
        }
      }),
    [built.id],
  )

  // a removed event shows only its notice: the list of the series below it (built into the page) is hidden
  useEffect(() => {
    document.querySelector('.event-page')?.toggleAttribute('data-gone', gone)
  }, [gone])

  if (gone) {
    return (
      <>
        <h1>{event.name}</h1>
        <p class="event-page__note event-page__gone" role="status">
          This event is no longer listed. <a href="/">See all events</a>
        </p>
      </>
    )
  }
  return (
    <>
      <EventHeader event={event} today={today} builtAt={builtAt} />
      <EventButtons event={event} today={today} path={path} />
      {!hasEventLinks(event) && <p class="event-page__note">No website has been listed for this event yet.</p>}
      <Details event={event} />
    </>
  )
}
