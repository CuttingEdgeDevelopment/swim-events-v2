/**
 * Structured data (schema.org JSON-LD) that tells search engines and AI tools what the site is
 * and which events it lists. The site part is on every page (src/layouts/DefaultLayout.astro);
 * the events are added to the home page head (src/pages/index.astro).
 * Each event page (src/pages/events/[id].astro) adds its own event with `eventData`.
 */
import { COUNTRIES } from './countries'
import { eventPath } from './event-path'
import { parseLocation } from './locations'
import type { SwimEvent } from './supabase'

export const SITE = 'https://swim-events.com'
const ORGANIZATION_ID = `${SITE}/#organization`
const WEBSITE_ID = `${SITE}/#website`

type Thing = Record<string, unknown>

/** Swim Events as an organisation and as a website, for the site name and logo in search results. */
export function siteData(sameAs: string[] = []): Thing {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: 'Swim Events',
        url: `${SITE}/`,
        logo: `${SITE}/apple-touch-icon.png`,
        ...(sameAs.length ? { sameAs } : {}),
      },
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        name: 'Swim Events',
        alternateName: 'Swim Events Calendar',
        url: `${SITE}/`,
        inLanguage: 'en',
        publisher: { '@id': ORGANIZATION_ID },
      },
    ],
  }
}

/** Where the event takes place: the venue (when known) in its city and country, or the place as stored. */
function place(event: SwimEvent): Thing {
  const parsed = parseLocation(event)
  if (!parsed) {
    const text = (event.city ?? event.location ?? '').trim()
    return { '@type': 'Place', name: event.venue || text, address: text }
  }
  return {
    '@type': 'Place',
    name: event.venue || `${parsed.city}, ${parsed.country}`,
    address: {
      '@type': 'PostalAddress',
      addressLocality: parsed.city,
      // ISO code where there is one (Chinese Taipei has none), else the country's name
      addressCountry: COUNTRIES[parsed.code]?.iso?.toUpperCase() ?? parsed.country,
    },
  }
}

const CURRENCIES: Record<string, string> = {
  CHF: 'CHF',
  EUR: 'EUR',
  '€': 'EUR',
  USD: 'USD',
  $: 'USD',
  GBP: 'GBP',
  '£': 'GBP',
}

/**
 * The price as free text ("Free", "CHF 15", "25 EUR") turned into what search engines read: a
 * number and a currency where both can be told, "0" for free. Anything else, such as "from CHF 15
 * per day", is passed on as a description only, so nothing is guessed.
 */
export function priceData(price: string): Thing {
  const text = price.trim()
  if (/^(free|free entry|no charge|gratis|kostenlos|gratuit)$/i.test(text)) return { price: '0' }
  const match =
    text.match(/^(CHF|EUR|USD|GBP|€|\$|£)\s*(\d+(?:[.,]\d{1,2})?)$/i) ??
    text.match(/^(\d+(?:[.,]\d{1,2})?)\s*(CHF|EUR|USD|GBP|€|\$|£)$/i)
  if (!match) return { description: text }
  const [amount, currency] = /^\d/.test(match[1]) ? [match[1], match[2]] : [match[2], match[1]]
  return { price: amount.replace(',', '.'), priceCurrency: CURRENCIES[currency.toUpperCase()] ?? CURRENCIES[currency] }
}

/** The address of the event's own page, for example https://swim-events.com/events/17/swiss-swim-open. */
export const eventUrl = (event: Pick<SwimEvent, 'id' | 'name'>): string => `${SITE}${eventPath(event)}`

/**
 * One event: name, dates (with the start time when it is set, local to the venue and without a
 * time zone; never a default one), place, organiser, featured athletes, series, an offer when a
 * price is set, and its official website. Camps and clinics are education events.
 * Its address is its own page on this site; the official website is listed as `sameAs`.
 */
export function eventData(event: SwimEvent): Thing {
  const page = eventUrl(event)
  const start = event.dateStart.slice(0, 10)
  return {
    '@type': event.type === 'camp' || event.type === 'clinic' ? 'EducationEvent' : 'SportsEvent',
    '@id': `${page}#event`,
    name: event.name,
    startDate: event.startTime ? `${start}T${event.startTime}` : start,
    endDate: event.dateEnd.slice(0, 10),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: place(event),
    url: page,
    ...(event.link ? { sameAs: event.link } : {}),
    ...(event.host ? { organizer: { '@type': 'Organization', name: event.host } } : {}),
    ...(event.athletes?.length ? { performer: event.athletes.map((name) => ({ '@type': 'Person', name })) } : {}),
    ...(event.series
      ? {
          superEvent: {
            '@type': 'EventSeries',
            name: event.series.name,
            ...(event.series.website ? { url: event.series.website } : {}),
          },
        }
      : {}),
    ...(event.price ? { offers: { '@type': 'Offer', url: event.ticketsLink || page, ...priceData(event.price) } } : {}),
  }
}

/** Every event that hasn't ended by `today` ("2026-11-21"); search engines ignore past ones. */
export function eventsData(events: SwimEvent[], today: string): Thing {
  return {
    '@context': 'https://schema.org',
    '@graph': events.filter((event) => event.dateEnd.slice(0, 10) >= today).map(eventData),
  }
}

/** JSON for a `<script type="application/ld+json">`, safe against a `</script>` in an event name. */
export function jsonLd(data: Thing): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
