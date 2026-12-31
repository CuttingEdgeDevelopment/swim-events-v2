/**
 * Using the site without a connection, in the browser: the last event list, saved on the device, and
 * whether the page is offline. The files themselves are kept by the service worker (src/sw/sw.js).
 */
import type { ListEvent } from '../components/events/types'

export const SAVED_LIST_KEY = 'swim-events:saved-list'
/** Raise this when a saved event changes shape: a copy saved by an older version is then ignored. */
const SAVED_VERSION = 1
/** Sent on `window` when the page goes offline or comes back; `detail` is an `OfflineChange`. */
export const OFFLINE_EVENT = 'swim-events:offline'

export type SavedList = { at: number; events: ListEvent[] }
export type OfflineChange = { offline: boolean; at: number | null }

export function saveList(events: ListEvent[], at = Date.now()): void {
  try {
    localStorage.setItem(SAVED_LIST_KEY, JSON.stringify({ v: SAVED_VERSION, at, events }))
  } catch {
    // no storage, or full: offline shows the list the page was built with
  }
}

export function parseList(value: string | null): SavedList | null {
  try {
    const saved = JSON.parse(value ?? 'null')
    if (saved?.v !== SAVED_VERSION || typeof saved.at !== 'number' || !Array.isArray(saved.events)) return null
    return saved.events.length > 0 ? { at: saved.at, events: saved.events } : null
  } catch {
    return null
  }
}

export function readList(): SavedList | null {
  try {
    return parseList(localStorage.getItem(SAVED_LIST_KEY))
  } catch {
    return null
  }
}

const day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

/** What the offline bar says; `at` is when the list on screen was loaded. */
export function offlineText(at: number | null): string {
  if (!at) return 'You’re offline.'
  const when = new Date(at)
  return `You’re offline. List from ${day.format(when).replace(',', '')}, ${clock.format(when)}.`
}

export function setOffline(offline: boolean, at: number | null = null): void {
  document.documentElement.toggleAttribute('data-offline', offline)
  window.dispatchEvent(new CustomEvent<OfflineChange>(OFFLINE_EVENT, { detail: { offline, at } }))
}

/**
 * Whether there really is no connection, asked after loading the events failed: a problem with the events
 * alone must not read as "offline". The service worker leaves HEAD requests alone, so this reaches the site.
 */
export async function isOffline(): Promise<boolean> {
  if (!navigator.onLine) return true
  try {
    await fetch('/site.webmanifest', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(3000) })
    return false
  } catch {
    return true
  }
}
