// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createAnalytics, type AnalyticsEvent } from '../src/analytics'

const clientId = 'brew_client_0123456789abcdef0123456789abcdef'
const rows: Array<AnalyticsEvent> = []
const clients: Array<{ shutdown: () => Promise<void> }> = []

function start() {
  const tracker = createAnalytics({
    clientId,
    beforeSend(event) {
      rows.push(event)
      return null
    },
  })
  clients.push(tracker)
  return tracker
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  history.replaceState({}, '', '/billing?utm_source=prior')
})
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.shutdown()))
  rows.length = 0
  vi.useRealTimers()
})

it.each([
  'identify',
  'logout',
  'account switch',
  'session expiry',
  'other tab',
])(
  'restarts SPA page timing on %s without emitting another page view',
  (change) => {
    const tracker = start()
    if (change !== 'identify') tracker.identify('first')
    history.replaceState({}, '', '/billing')
    const minutes = change === 'session expiry' ? 31 : 3
    vi.setSystemTime(Date.now() + minutes * 60_000)
    if (change === 'logout') tracker.reset()
    else if (change === 'session expiry') tracker.track('activity')
    else if (change === 'other tab') {
      const key = 'brew.analytics.' + clientId + '.'
      const newValue = JSON.stringify({
        anonymousId: crypto.randomUUID(),
        sessionId: crypto.randomUUID(),
        last: Date.now(),
        sampled: true,
      })
      window.dispatchEvent(new StorageEvent('storage', { key, newValue }))
    } else tracker.identify('second')
    vi.setSystemTime(Date.now() + 1000)
    history.pushState({}, '', '/home')
    const leaves = rows.filter((row) => row.event === 'product.page_left')
    expect(leaves).toHaveLength(1)
    expect(leaves[0]?.properties?.duration_ms).toBe(1000)
    expect(leaves[0]?.context).not.toHaveProperty('utm_source')
    expect(leaves[0]?.sessionId).toBe(tracker.getSessionId())
    expect(
      rows
        .filter((row) => row.event === 'product.page_viewed')
        .map((row) => row.context.path)
    ).toEqual(['/billing', '/home'])
  }
)

it('preserves timing when the same account refreshes its proof', () => {
  const tracker = start()
  tracker.identify('first', {}, 'old_proof')
  vi.setSystemTime(Date.now() + 3000)
  tracker.identify('first', {}, 'new_proof')
  vi.setSystemTime(Date.now() + 2000)
  history.pushState({}, '', '/home')
  const leave = rows.find((row) => row.event === 'product.page_left')
  expect(leave?.properties?.duration_ms).toBe(5000)
  expect(leave?.identityToken).toBe('new_proof')
})

it('does not carry the old page into a new session after clock rollback', () => {
  const tracker = start()
  tracker.identify('first')
  const session = tracker.getSessionId()
  vi.setSystemTime(Date.now() - 60_000)
  history.pushState({}, '', '/home')
  expect(rows.some((row) => row.event === 'product.page_left')).toBe(false)
  const home = rows.at(-1)
  expect(home?.event).toBe('product.page_viewed')
  expect(home?.sessionId).not.toBe(session)
  expect(home?.userId).toBeUndefined()
})

it('does not start another page on reset while the page is hidden', () => {
  const tracker = start()
  window.dispatchEvent(new Event('pagehide'))
  tracker.reset()
  vi.setSystemTime(Date.now() + 5000)
  window.dispatchEvent(new Event('pageshow'))
  vi.setSystemTime(Date.now() + 1200)
  history.pushState({}, '', '/next')
  expect(
    rows.filter((row) => row.event === 'product.page_viewed')
  ).toHaveLength(3)
  const leaves = rows.filter((row) => row.event === 'product.page_left')
  expect(leaves).toHaveLength(2)
  expect(leaves[1]?.properties?.duration_ms).toBe(1200)
})
