/**
 * The address of an event's own page: /events/<id>/<name>. The number picks the event, so the name part
 * is only there to read well. A renamed event keeps its number, and the site serves the same page for
 * any name after it (see the rewrite rule in netlify.toml).
 */

/** The name part is cut at a whole word once it is longer than this. */
export const MAX_SLUG_LENGTH = 120

/** Used when a name has no letters or digits that can go in an address (for example only Chinese characters). */
const FALLBACK_SLUG = 'event'

/** A name as an address part: lower case, no accents, anything but letters and digits as a single dash, cut at a whole word. */
export function eventSlug(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (slug === '') return FALLBACK_SLUG
  if (slug.length <= MAX_SLUG_LENGTH) return slug
  // cut before the first dash that is past the limit, so no word is cut in half
  const cut = slug.slice(0, MAX_SLUG_LENGTH + 1)
  const lastDash = cut.lastIndexOf('-')
  return lastDash > 0 ? cut.slice(0, lastDash) : slug.slice(0, MAX_SLUG_LENGTH)
}

/** The path of an event's page, for example /events/17/swiss-swim-open. */
export function eventPath(event: { id: number | string; name: string }): string {
  return `/events/${event.id}/${eventSlug(event.name)}`
}
