import type { ComponentChildren } from 'preact'
import type { ListEvent } from './types'

// Lucide icons (lucide.dev, ISC licence), the same set the Astro templates use through astro-icon
const ICONS = {
  pool: (
    <g>
      <path d="M19 5a2 2 0 0 0-2 2v11" />
      <path d="M2 18c.6.5 1.2 1 2.5 1c2.5 0 2.5-2 5-2c2.6 0 2.4 2 5 2c2.5 0 2.5-2 5-2c1.3 0 1.9.5 2.5 1M7 13h10M7 9h10" />
      <path d="M9 5a2 2 0 0 0-2 2v11" />
    </g>
  ),
  openWater: <path d="M2 12q2.5 2 5 0t5 0t5 0t5 0M2 19q2.5 2 5 0t5 0t5 0t5 0M2 5q2.5 2 5 0t5 0t5 0t5 0" />,
  ticket: (
    <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Zm11-4v2m0 10v2m0-8v2" />
  ),
}

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <span class="event-detail__icon">
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        {ICONS[name]}
      </svg>
    </span>
  )
}

function ExternalLink({ href, children }: { href: string; children: ComponentChildren }) {
  return (
    <a class="event-links__item" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span class="sr-only"> (opens in new tab)</span>
    </a>
  )
}

/**
 * The optional details under the dates: course and venue, host, the governing body, series and
 * featured athletes as tags, and the price (linked to the tickets page) and results link. Only what is
 * filled in shows; a plain event has none.
 */
export function hasDetails(event: ListEvent): boolean {
  return Boolean(
    event.course ||
    event.venue ||
    event.host ||
    event.federation ||
    event.series ||
    event.athletes?.length ||
    event.price ||
    event.ticketsLink ||
    event.resultsLink,
  )
}

export function EventDetails({ event, featured = false }: { event: ListEvent; featured?: boolean }) {
  const where = [event.course, event.venue].filter(Boolean).join(' · ')
  const hasTags = event.federation || event.series || event.athletes?.length
  const hasLinks = event.price || event.ticketsLink || event.resultsLink
  if (!hasDetails(event)) return null

  return (
    <div class={featured ? 'event-details event-details--featured' : 'event-details'}>
      {where && (
        <p class="event-detail">
          {event.course && <Icon name={event.course === 'OW' ? 'openWater' : 'pool'} />}
          {where}
        </p>
      )}
      {event.host && <p class="event-detail">Hosted by {event.host}</p>}
      {hasTags && (
        <ul class="event-tags">
          {event.federation && (
            <li>
              {/* the abbreviation alone says little to a screen reader */}
              <span class="event-tag event-tag--body" title={event.federation.name} aria-label={event.federation.name}>
                {event.federation.abbreviation}
              </span>
            </li>
          )}
          {event.series && (
            <li>
              <span class="event-tag event-tag--series">{event.series.name}</span>
            </li>
          )}
          {event.athletes?.map((athlete) => (
            <li key={athlete}>
              <span class="event-tag">{athlete}</span>
            </li>
          ))}
        </ul>
      )}
      {hasLinks && (
        <div class="event-links">
          {event.price && event.ticketsLink ? (
            <ExternalLink href={event.ticketsLink}>
              <Icon name="ticket" />
              {event.price}
            </ExternalLink>
          ) : event.price ? (
            <span class="event-links__item">{event.price}</span>
          ) : (
            event.ticketsLink && (
              <ExternalLink href={event.ticketsLink}>
                <Icon name="ticket" />
                Tickets
              </ExternalLink>
            )
          )}
          {event.resultsLink && <ExternalLink href={event.resultsLink}>Results</ExternalLink>}
        </div>
      )}
    </div>
  )
}
