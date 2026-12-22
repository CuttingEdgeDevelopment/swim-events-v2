import { useEffect, useState } from 'preact/hooks'
import { track } from '../../lib/analytics'
import { lostCase, lostEventId, lostPath, type Lost } from '../../lib/not-found'
import { fetchEvents } from '../../lib/supabase'

/**
 * The words of the 404 page. Built, it is the message for any wrong address. On an address under /events/ it asks
 * the events function which case this is: an event approved since the last build (its page comes with the next
 * one, its card is listed already) or a removed one. If that fails it stays as built. It also counts the missing
 * address with Simple Analytics (the path and the case, nothing else), once.
 */
export function NotFoundMessage() {
  const [lost, setLost] = useState<Lost | null>(null)

  useEffect(() => {
    let live = true
    const id = lostEventId(location.pathname)
    const done = (found: Lost) => {
      if (!live) return
      setLost(found)
      track('page_not_found', { path: lostPath(location.pathname), case: found.kind })
    }
    if (id === null) {
      done({ kind: 'other' })
    } else {
      fetchEvents()
        .then((events) => done(lostCase(id, events)))
        .catch((error) => {
          console.error('Error fetching events:', error)
          done({ kind: 'other' })
        })
    }
    return () => {
      live = false
    }
  }, [])

  return (
    <>
      <p class="lost__kicker">Wrong lane</p>
      {lost?.kind === 'new' ? (
        <>
          <h1 class="lost__title">This event was added recently</h1>
          <p class="lost__lead">
            Its own page can take up to 24 hours to appear. Until then, its card is already listed under All events.
          </p>
          <p class="lost__card">
            <a href={`/#event-${lost.id}`}>
              Show <strong>“{lost.name}”</strong> in All events
            </a>
          </p>
        </>
      ) : lost?.kind === 'gone' ? (
        <>
          <h1 class="lost__title">This event is no longer listed</h1>
          <p class="lost__lead">It has been removed.</p>
        </>
      ) : (
        <>
          <h1 class="lost__title">We couldn't find that page</h1>
          <p class="lost__lead">The link may be old or mistyped, or the event was removed. Try searching for it.</p>
        </>
      )}
      {lost?.kind !== 'new' && (
        <form class="lost__search" action="/" method="get" role="search">
          <label htmlFor="lost-q">Search</label>
          <input id="lost-q" name="q" type="search" placeholder="Search events…" autoComplete="off" />
        </form>
      )}
    </>
  )
}
