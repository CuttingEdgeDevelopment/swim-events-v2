import type { CalendarDate } from '../../lib/countdown'
import { eventTiming } from '../../lib/countdown'
import { quickLinks } from '../../lib/event-page'
import { Icon } from '../events/Icon'
import type { ListEvent } from '../events/types'

/**
 * The event's own links as rows (icon, label, where it goes, the outbound-link icon): the official website, the
 * results (first once the event has ended) and the tickets, with the price when there is one. Nothing at all when
 * the event has no links. The clicks are counted like the website link on the cards.
 */
export function QuickLinks({ event, today }: { event: ListEvent; today: CalendarDate }) {
  const ended = eventTiming(event.dateStart, event.dateEnd, today).kind === 'past'
  const links = quickLinks(event, ended)
  if (links.length === 0) return null
  return (
    <section aria-labelledby="quick-links-heading">
      <h2 id="quick-links-heading">Quick links</h2>
      <ul class="quick-links">
        {links.map((link) => (
          <li key={link.href}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              data-track="official_link"
              data-event-id={event.id}
              data-event-name={event.name.replace(/\s+/g, ' ').trim()}
            >
              <Icon name={link.icon} size="1.25em" />
              <span class="quick-links__text">
                <span class="quick-links__label">{link.label}</span>
                {link.detail && <span class="quick-links__detail">{link.detail}</span>}
              </span>
              <Icon name="external" />
              <span class="sr-only"> (opens in new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
