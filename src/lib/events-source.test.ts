import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchBuildEvents, fixtureEvents, loadBuildEvents, todayInZurich } from './events-source'

const today = { year: 2026, month: 12, day: 5 }

afterEach(() => vi.unstubAllGlobals())

describe('todayInZurich', () => {
  it('uses the Zurich date, not UTC', () => {
    // 23:30 UTC on 5 Dec is already 6 Dec in Zurich
    expect(todayInZurich(new Date('2026-12-05T23:30:00Z'))).toEqual({ year: 2026, month: 12, day: 6 })
    expect(todayInZurich(new Date('2026-07-05T21:30:00Z'))).toEqual({ year: 2026, month: 7, day: 5 })
  })
})

describe('fixtureEvents', () => {
  it('keeps the dates on the day they were written for', () => {
    expect(fixtureEvents(today)[0]).toMatchObject({ dateStart: '2026-12-12', dateEnd: '2026-12-13' })
  })
  it('moves them with the build date', () => {
    expect(fixtureEvents({ year: 2027, month: 1, day: 5 })[0]).toMatchObject({ dateStart: '2027-01-12' })
  })
  it('repeats the samples for a bigger list, each with its own id and dates', () => {
    const events = fixtureEvents(today, 150)
    expect(events).toHaveLength(150)
    expect(new Set(events.map((event) => event.id)).size).toBe(150)
    expect(events[8].dateStart).not.toBe(events[0].dateStart)
  })
})

describe('loadBuildEvents', () => {
  it('has no events without a URL', async () => {
    expect(await loadBuildEvents('', today)).toEqual({ events: [], source: 'none', today })
  })
  it('uses the sample events for the CI placeholder host', async () => {
    const result = await loadBuildEvents('https://placeholder.supabase.co', today)
    expect(result.source).toBe('fixture')
    expect(result.events.length).toBeGreaterThan(0)
  })
  it('loads real events from the Edge Function', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ id: 1, name: 'A', dateStart: '2026-12-06', dateEnd: '2026-12-06', link: null }])),
    )
    vi.stubGlobal('fetch', fetchMock)
    const result = await loadBuildEvents('https://abc.supabase.co/', today)
    expect(result.source).toBe('supabase')
    expect(result.events).toHaveLength(1)
    expect(fetchMock.mock.calls[0][0]).toBe('https://abc.supabase.co/functions/v1/events')
  })
})

describe('fetchBuildEvents', () => {
  it('fails on an HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 500 })))
    await expect(fetchBuildEvents('https://abc.supabase.co')).rejects.toThrow('HTTP 500')
  })
  it('fails on an empty list', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('[]')))
    await expect(fetchBuildEvents('https://abc.supabase.co')).rejects.toThrow('no events')
  })
  it('fails when the request itself fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    await expect(fetchBuildEvents('https://abc.supabase.co')).rejects.toThrow('offline')
  })
})
