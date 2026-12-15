// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createAnalytics, type AnalyticsEvent } from '../src/analytics'

afterEach(() => {
  vi.unstubAllGlobals()
})

it.each([
  { limit: 20, hasOversizedEvent: true, requests: 15 },
  { limit: 5, hasOversizedEvent: false, requests: 35 },
  { limit: 0, hasOversizedEvent: false, requests: 195 },
])(
  'bounds 413 splits to their original batch at a $limit event server limit',
  async ({ limit, hasOversizedEvent, requests }) => {
    const onError = vi.fn()
    const accepted: Array<number> = []
    const attempts: Array<number> = []
    const ids = new Set<string>()
    const fetcher = vi.fn<typeof fetch>((_, init) => {
      if (typeof init?.body !== 'string') throw new TypeError('Missing body')
      const { events } = JSON.parse(init.body) as {
        events: Array<AnalyticsEvent>
      }
      const indices = events.map((event) => {
        const index = Number(event.properties?.index)
        ids.add(index + ':' + event.eventId)
        return index
      })
      attempts.push(indices.length)
      if (indices.length > limit || (hasOversizedEvent && indices.includes(0)))
        return Promise.resolve(
          new Response('private@example.org', { status: 413 })
        )
      accepted.push(...indices)
      return Promise.resolve(Response.json({ rejected: 0 }))
    })
    vi.stubGlobal('fetch', fetcher)
    const tracker = createAnalytics({
      clientId: 'brew_client_0123456789abcdef0123456789abcdef',
      autocapture: false,
      persistence: 'memory',
      onError,
    })
    for (let index = 0; index < 100; index++) tracker.track('queued', { index })
    await tracker.flush()
    await tracker.shutdown()
    expect(attempts).toHaveLength(requests)
    expect(attempts.filter((size) => size === 20)).toHaveLength(5)
    const expected = Array.from({ length: 100 }, (_, i) => i).filter(
      (i) => limit > 0 && !(hasOversizedEvent && i === 0)
    )
    expect(accepted).toEqual(expected)
    expect(ids.size).toBe(100)
    expect(onError.mock.calls).toEqual(
      Array.from({ length: 100 - expected.length }, () => [
        { code: 'REJECTED', status: 413 },
      ])
    )
  }
)
