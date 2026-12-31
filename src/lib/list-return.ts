import type { Tab } from '../components/events/model'

/**
 * Keeps the list's filters and tab for one journey only: from the list to an event page and back. Browser Back
 * restores them from the history entry; the "All events" link gets them from here. A visit that starts anywhere
 * else starts as usual.
 */
const LIST_KEY = 'swim-events:list'
const RETURN_KEY = 'swim-events:return-tab'

export type SavedList = { search: string; tab: Tab }

const asTab = (value: unknown): Tab | null => (value === 'upcoming' || value === 'past' || value === 'favourites' ? value : null)

export function parseSaved(value: string | null): SavedList | null {
  try {
    const saved = JSON.parse(value ?? 'null')
    const tab = asTab(saved?.tab)
    // only a query string, so the link can't be turned into another address
    if (!tab || typeof saved.search !== 'string' || !/^(\?.*)?$/.test(saved.search)) return null
    return { search: saved.search, tab }
  } catch {
    return null
  }
}

/** Whether an event page was reached from the list, or from another event page on the same journey. */
export function onJourney(referrer: string, origin: string): boolean {
  if (!URL.canParse(referrer)) return false
  const from = new URL(referrer)
  return from.origin === origin && (from.pathname === '/' || from.pathname.startsWith('/events/'))
}

/** On the list: saves the filters and tab when a link to an event page is followed. Returns how to stop. */
export function rememberList(): () => void {
  const save = (event: Event) => {
    if (!(event.target as Element).closest?.('a[href^="/events/"]')) return
    const tab = asTab(history.state?.tab) ?? 'upcoming'
    try {
      sessionStorage.setItem(LIST_KEY, JSON.stringify({ search: location.search, tab }))
    } catch {
      // no storage: "All events" opens the whole list, as before
    }
  }
  document.addEventListener('click', save, true)
  return () => document.removeEventListener('click', save, true)
}

/** On the list: the tab to open, from this history entry or from the "All events" link just followed. */
export function restoredTab(): Tab | null {
  let returned: string | null = null
  try {
    returned = sessionStorage.getItem(RETURN_KEY)
    sessionStorage.removeItem(RETURN_KEY)
  } catch {
    // no storage
  }
  return asTab(returned) ?? asTab(history.state?.tab)
}

/** On an event page: points its links to the list back at the list as it was left. */
export function linkBackToList(page: HTMLElement): void {
  let saved: SavedList | null = null
  try {
    if (onJourney(document.referrer, location.origin)) saved = parseSaved(sessionStorage.getItem(LIST_KEY))
    else sessionStorage.removeItem(LIST_KEY)
  } catch {
    return
  }
  if (!saved) return
  const { search, tab } = saved
  const toList = (link: HTMLAnchorElement) => (link.href = `/${search}`)
  page.querySelectorAll<HTMLAnchorElement>('a[href="/"]').forEach(toList)
  // delegated: the "See all events" link of a removed event appears later
  page.addEventListener('click', (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href="/"], a[href^="/?"]')
    if (!link) return
    toList(link)
    try {
      sessionStorage.setItem(RETURN_KEY, tab)
    } catch {
      // no storage
    }
  })
}
