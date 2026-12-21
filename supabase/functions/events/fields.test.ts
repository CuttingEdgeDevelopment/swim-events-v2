// Run with `deno test supabase/functions/events`
import { assertEquals } from 'jsr:@std/assert@1'
import { clock, shapeEvent } from './fields.ts'

const plain = {
  id: 1,
  name: 'Swiss Club Championship',
  city: 'Oberkirch',
  country: 'SUI',
  dateStart: '2026-11-28',
  dateEnd: '2026-11-28',
  link: 'https://example.com',
  course: null,
  venue: null,
  host: null,
  start_time: null,
  results_link: null,
  tickets_link: null,
  price: null,
  athletes: null,
  type: 'competition',
  series_season: null,
  federation: null,
  series: null,
}

Deno.test('an event with nothing new filled in keeps the new fields empty', () => {
  const event = shapeEvent(plain)
  assertEquals(event.course, null)
  assertEquals(event.startTime, null)
  assertEquals(event.athletes, null)
  assertEquals(event.federation, null)
  assertEquals(event.series, null)
  assertEquals(event.seriesSeason, null)
  assertEquals(event.type, 'competition')
  assertEquals(event.name, 'Swiss Club Championship')
  assertEquals(event.dateStart, '2026-11-28')
})

Deno.test('filled fields come through with the names the site uses', () => {
  const event = shapeEvent({
    ...plain,
    course: 'LCM',
    venue: 'Europa-Sportpark',
    start_time: '09:30:00',
    results_link: 'https://example.com/results',
    tickets_link: 'https://example.com/tickets',
    price: 'EUR 25',
    athletes: ['Athlete One', 'Athlete Two'],
    federation: { abbreviation: 'WA', name: 'World Aquatics' },
    series_season: '2025/26',
    series: { name: 'World Cup 2026', website: null },
  })
  assertEquals(event.course, 'LCM')
  assertEquals(event.startTime, '09:30')
  assertEquals(event.resultsLink, 'https://example.com/results')
  assertEquals(event.ticketsLink, 'https://example.com/tickets')
  assertEquals(event.athletes, ['Athlete One', 'Athlete Two'])
  assertEquals(event.federation, { abbreviation: 'WA', name: 'World Aquatics' })
  assertEquals(event.seriesSeason, '2025/26')
  assertEquals(event.series, { name: 'World Cup 2026', website: null })
})

Deno.test('an empty athlete list and empty texts count as nothing', () => {
  const event = shapeEvent({ ...plain, athletes: [], venue: '' })
  assertEquals(event.athletes, null)
  assertEquals(event.venue, null)
})

Deno.test('times show without seconds, and anything else is dropped', () => {
  assertEquals(clock('09:00:00'), '09:00')
  assertEquals(clock('18:45'), '18:45')
  assertEquals(clock(null), null)
  assertEquals(clock('later'), null)
})
