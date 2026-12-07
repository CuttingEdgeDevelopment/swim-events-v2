/** How often a page that stays open looks for new events. */
export const REFRESH_EVERY_MS = 2 * 60 * 60 * 1000
/** A page that comes back into view refreshes when its events are older than this. */
export const REFRESH_WHEN_STALE_MS = 60 * 60 * 1000

/** The parts of `document` the refresh uses; a test passes its own. */
export type Visibility = {
  readonly visibilityState: string
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

type Options = {
  everyMs?: number
  staleMs?: number
  now?: () => number
  page?: Visibility
}

/**
 * Loads the events now, then again every `everyMs` while the page stays open, and whenever the page comes
 * back into view with events older than `staleMs`. A hidden page waits until it is shown again. `refresh`
 * resolves to whether the events loaded: after a failure the page stays "stale", so the next time it is
 * shown (or the next interval) tries again. Returns the function that stops it.
 */
export function autoRefresh(
  refresh: () => Promise<boolean>,
  { everyMs = REFRESH_EVERY_MS, staleMs = REFRESH_WHEN_STALE_MS, now = Date.now, page = document }: Options = {},
): () => void {
  let loadedAt = Number.NEGATIVE_INFINITY
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let stopped = false

  const run = async () => {
    if (running) return
    running = true
    clearTimeout(timer)
    try {
      if (await refresh()) loadedAt = now()
    } catch {
      // the caller reports failures; the next try is on the schedule
    }
    running = false
    if (!stopped) timer = setTimeout(onTimer, everyMs)
  }

  // A hidden page does not load; being shown again does, as its events are over `staleMs` old by then
  const onTimer = () => {
    if (page.visibilityState === 'visible') void run()
  }
  const onVisibility = () => {
    if (page.visibilityState === 'visible' && !running && now() - loadedAt >= staleMs) void run()
  }

  page.addEventListener('visibilitychange', onVisibility)
  void run()
  return () => {
    stopped = true
    clearTimeout(timer)
    page.removeEventListener('visibilitychange', onVisibility)
  }
}
