import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { BrewInputError } from '../../../src/core/errors'
import {
  createEventsAnalytics,
  createEventsAnalyticsAll,
} from '../../../src/resources/analytics/events'
import { makeTestHttpClient } from '../../helpers/http-client'
import { server } from '../../msw/server'

describe('analytics.events', () => {
  it('GETs /v1/analytics/events with recipient filter and returns { data, pagination, range }', async () => {
    let url: string | undefined
    server.use(
      http.get('https://brew.new/api/v1/analytics/events', ({ request }) => {
        url = request.url
        return HttpResponse.json({
          data: [
            {
              id: 'evt_1',
              occurredAt: '2026-04-08T12:34:56.789Z',
              domain: 'email',
              eventType: 'opened',
              recipientEmail: 'jane@example.com',
              emailId: 'eml_launch',
            },
          ],
          pagination: { limit: 50, cursor: null, hasMore: false },
          range: {
            from: '2026-04-01T00:00:00.000Z',
            to: '2026-04-08T00:00:00.000Z',
          },
        })
      })
    )

    const { client } = makeTestHttpClient()
    const events = createEventsAnalytics(client)

    const result = await events({ recipient: 'jane@example.com' })

    expect(new URL(url!).searchParams.get('recipient')).toBe('jane@example.com')
    expect(result.data[0]?.eventType).toBe('opened')
    expect(result.range.from).toBe('2026-04-01T00:00:00.000Z')
  })

  it.each([
    ['groupBy', { eventType: 'delivered', groupBy: 'eventType' }],
    ['bucket', { eventType: 'delivered', bucket: 'day' }],
    ['timeZone', { eventType: 'delivered', timeZone: 'America/New_York' }],
  ])('refuses %s (a grouped count) before any request', async (key, input) => {
    let requests = 0
    server.use(
      http.get('https://brew.new/api/v1/analytics/events', () => {
        requests += 1
        return HttpResponse.json({})
      })
    )

    const { client } = makeTestHttpClient()
    const events = createEventsAnalytics(client)

    const error = await events(input as never).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(BrewInputError)
    expect((error as BrewInputError).param).toBe(key)
    expect((error as BrewInputError).message).toContain('eventCounts')
    expect((error as BrewInputError).message).not.toContain('same input')
    expect(requests).toBe(0)
  })

  it('types groupBy and bucket out of the row input', () => {
    const { client } = makeTestHttpClient()
    const events = createEventsAnalytics(client)
    // @ts-expect-error grouped counts belong to analytics.eventCounts
    const refused = () => events({ groupBy: 'eventType' })
    expect(refused).toBeTypeOf('function')
  })
})

describe('analytics.eventsAll', () => {
  it('pages the whole feed for one recipient', async () => {
    server.use(
      http.get('https://brew.new/api/v1/analytics/events', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor')
        if (cursor === null) {
          return HttpResponse.json({
            data: [
              {
                id: 'evt_1',
                occurredAt: '2026-04-08T12:00:00.000Z',
                domain: 'email',
                eventType: 'delivered',
              },
            ],
            pagination: { limit: 1, cursor: 'p2', hasMore: true },
            range: {
              from: '2026-04-01T00:00:00.000Z',
              to: '2026-04-08T00:00:00.000Z',
            },
          })
        }
        return HttpResponse.json({
          data: [
            {
              id: 'evt_2',
              occurredAt: '2026-04-08T13:00:00.000Z',
              domain: 'email',
              eventType: 'opened',
            },
          ],
          pagination: { limit: 1, cursor: null, hasMore: false },
          range: {
            from: '2026-04-01T00:00:00.000Z',
            to: '2026-04-08T00:00:00.000Z',
          },
        })
      })
    )

    const { client } = makeTestHttpClient()
    const eventsAll = createEventsAnalyticsAll(client)

    const ids: Array<string> = []
    for await (const row of eventsAll({ recipient: 'jane@example.com' })) {
      ids.push(row.id)
    }

    expect(ids).toEqual(['evt_1', 'evt_2'])
  })

  it('refuses a grouped count on the first page, before any request', async () => {
    let requests = 0
    server.use(
      http.get('https://brew.new/api/v1/analytics/events', () => {
        requests += 1
        return HttpResponse.json({})
      })
    )

    const { client } = makeTestHttpClient()
    const eventsAll = createEventsAnalyticsAll(client)

    await expect(
      eventsAll({ bucket: 'day' } as never).next()
    ).rejects.toBeInstanceOf(BrewInputError)
    expect(requests).toBe(0)
  })
})
