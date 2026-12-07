import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { autoRefresh, REFRESH_EVERY_MS, REFRESH_WHEN_STALE_MS, type Visibility } from './auto-refresh'

const HOUR = 60 * 60 * 1000

function fakePage() {
  const listeners = new Set<() => void>()
  const page: Visibility & { visibilityState: string } = {
    visibilityState: 'visible',
    addEventListener: (_type, listener) => void listeners.add(listener),
    removeEventListener: (_type, listener) => void listeners.delete(listener),
  }
  return {
    page,
    listeners,
    show: () => {
      page.visibilityState = 'visible'
      listeners.forEach((listener) => listener())
    },
    hide: () => {
      page.visibilityState = 'hidden'
      listeners.forEach((listener) => listener())
    },
  }
}

describe('autoRefresh', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const setup = (results: boolean[] = []) => {
    const view = fakePage()
    const refresh = vi.fn(async () => results.shift() ?? true)
    const stop = autoRefresh(refresh, { page: view.page, now: () => Date.now() })
    return { ...view, refresh, stop }
  }

  it('is two hours and one hour', () => {
    expect(REFRESH_EVERY_MS).toBe(2 * HOUR)
    expect(REFRESH_WHEN_STALE_MS).toBe(HOUR)
  })

  it('loads at once, then every two hours while visible', async () => {
    const { refresh } = setup()
    expect(refresh).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2 * HOUR - 1)
    expect(refresh).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(refresh).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(2 * HOUR)
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('does not load a hidden page, and loads it when shown with old events', async () => {
    const { refresh, hide, show } = setup()
    hide()
    await vi.advanceTimersByTimeAsync(2 * HOUR)
    expect(refresh).toHaveBeenCalledTimes(1)
    show()
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('leaves events younger than an hour alone when the page is shown', async () => {
    const { refresh, hide, show } = setup()
    await vi.advanceTimersByTimeAsync(HOUR - 1)
    hide()
    show()
    expect(refresh).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    hide()
    show()
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('tries again when the page is shown after a failure', async () => {
    const { refresh, hide, show } = setup([false])
    await vi.advanceTimersByTimeAsync(0)
    hide()
    show()
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('does not start a second load while one is running', async () => {
    const view = fakePage()
    let finish: (ok: boolean) => void = () => {}
    const refresh = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)))
    autoRefresh(refresh, { page: view.page })
    view.hide()
    view.show()
    expect(refresh).toHaveBeenCalledTimes(1)
    finish(true)
  })

  it('stops', async () => {
    const { refresh, stop, listeners } = setup()
    stop()
    await vi.advanceTimersByTimeAsync(5 * HOUR)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(listeners.size).toBe(0)
  })
})
