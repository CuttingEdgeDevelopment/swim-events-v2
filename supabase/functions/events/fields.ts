// The shape one event has in the response: the database's own columns for the older fields, and
// the newer optional ones named the way the site uses them (camelCase, nested governing body and
// series). Empty optional fields are null, so the site shows nothing for them.

/** The columns and joined rows the function asks for. Nothing else leaves the database. */
export const FIELDS =
  'id, name, city, country, dateStart, dateEnd, link, course, venue, host, start_time, results_link, ' +
  'tickets_link, price, athletes, type, series_season, federation:federations(abbreviation, name), series(name, website)'

type Row = Record<string, unknown>

const orNull = <T>(value: T | null | undefined): T | null => (value === undefined || value === '' ? null : value)

/** "09:30:00" becomes "09:30"; the site never shows seconds. */
export const clock = (time: unknown): string | null =>
  typeof time === 'string' && /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : null

export function shapeEvent(row: Row) {
  const federation = row.federation as { abbreviation: string; name: string } | null | undefined
  const series = row.series as { name: string; website: string | null } | null | undefined
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    country: row.country,
    dateStart: row.dateStart,
    dateEnd: row.dateEnd,
    link: row.link,
    course: orNull(row.course),
    venue: orNull(row.venue),
    host: orNull(row.host),
    startTime: clock(row.start_time),
    resultsLink: orNull(row.results_link),
    ticketsLink: orNull(row.tickets_link),
    price: orNull(row.price),
    athletes: Array.isArray(row.athletes) && row.athletes.length ? row.athletes : null,
    type: row.type ?? 'competition',
    federation: federation ? { abbreviation: federation.abbreviation, name: federation.name } : null,
    seriesSeason: orNull(row.series_season),
    series: series ? { name: series.name, website: orNull(series.website) } : null,
  }
}
