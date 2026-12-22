import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'

import { createBrewClient } from '../../src/index'
import { server } from '../msw/server'

const BASE_URL = 'https://brew.new/api'

function createClient() {
  return createBrewClient({
    apiKey: 'brew_test_cdp',
    baseUrl: BASE_URL,
    maxRetries: 0,
  })
}

describe('CDP resources', () => {
  it('supports contacts.timeline, contacts.merge, and contacts.erase', async () => {
    let timelineUrl: URL | undefined
    let mergeBody: unknown
    let erasePath: string | undefined
    let eraseIdempotencyKey: string | null = null

    server.use(
      http.get(`${BASE_URL}/v1/contacts/:email/timeline`, ({ request }) => {
        timelineUrl = new URL(request.url)
        return HttpResponse.json({
          contactId: 'con_1',
          contact: {
            contactId: 'con_1',
            email: 'ada+test@example.com',
            firstName: 'Ada',
            lastName: 'Lovelace',
            timezone: 'UTC',
            locale: 'en-US',
            subscribed: true,
            suppressed: false,
            attributes: {},
            version: 1,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
          },
          recency: {},
          events: [],
        })
      }),
      http.post(`${BASE_URL}/v1/contacts/merge`, async ({ request }) => {
        mergeBody = await request.json()
        return HttpResponse.json({
          contactId: 'con_target',
          absorbedContactId: 'con_source',
          merged: true,
          aliasIds: ['con_source'],
          contact: null,
        })
      }),
      http.post(`${BASE_URL}/v1/contacts/:email/erase`, ({ request }) => {
        erasePath = new URL(request.url).pathname
        eraseIdempotencyKey = request.headers.get('idempotency-key')
        return HttpResponse.json({
          contactId: 'con_1',
          erased: true,
          erasedContactIds: ['con_1'],
          erasedEvents: 12,
        })
      })
    )

    const brew = createClient()
    const timeline = await brew.contacts.timeline({
      email: 'ada+test@example.com',
      eventKinds: 'purchase,email_opened',
      engagement: 'countable',
      includeRecencyFor: 'purchase',
      from: '2026-01-01T00:00:00Z',
      to: '2026-02-01T00:00:00Z',
      limit: 25,
    })
    expect(timelineUrl?.pathname).toBe(
      '/api/v1/contacts/ada%2Btest%40example.com/timeline'
    )
    expect(timelineUrl?.searchParams.get('eventKinds')).toBe(
      'purchase,email_opened'
    )
    expect(timelineUrl?.searchParams.get('engagement')).toBe('countable')
    expect(timelineUrl?.searchParams.get('includeRecencyFor')).toBe('purchase')
    expect(timelineUrl?.searchParams.get('from')).toBe('2026-01-01T00:00:00Z')
    expect(timelineUrl?.searchParams.get('to')).toBe('2026-02-01T00:00:00Z')
    expect(timelineUrl?.searchParams.get('limit')).toBe('25')
    expect(timeline.contactId).toBe('con_1')

    const merged = await brew.contacts.merge({
      source: { email: 'old@example.com' },
      target: { email: 'ada@example.com' },
    })
    expect(mergeBody).toEqual({
      source: { email: 'old@example.com' },
      target: { email: 'ada@example.com' },
    })
    expect(merged.contactId).toBe('con_target')
    expect(merged.absorbedContactId).toBe('con_source')

    const erased = await brew.contacts.erase(
      { email: 'ada+test@example.com' },
      { raw: true, idempotencyKey: 'erase-1' }
    )
    expect(erasePath).toBe('/api/v1/contacts/ada%2Btest%40example.com/erase')
    expect(eraseIdempotencyKey).toBe('erase-1')
    expect(erased.status).toBe(200)
    expect(erased.data.erased).toBe(true)
  })

  it('supports collect.identify, track, group, alias, and batch', async () => {
    const received: Record<string, unknown> = {}

    server.use(
      http.post(`${BASE_URL}/v1/collect/identify`, async ({ request }) => {
        received.identify = await request.json()
        return HttpResponse.json(
          {
            contactId: 'con_1',
            upsertResult: 'created',
            mergedContactIds: [],
            contact: null,
          },
          { status: 201 }
        )
      }),
      http.post(`${BASE_URL}/v1/collect/track`, async ({ request }) => {
        received.track = await request.json()
        return HttpResponse.json(
          {
            eventId: 'evt_1',
            contactId: 'con_1',
            event: 'checkout_completed',
            accepted: true,
            occurredAt: '2026-01-01T00:00:00Z',
          },
          { status: 202 }
        )
      }),
      http.post(`${BASE_URL}/v1/collect/group`, async ({ request }) => {
        received.group = await request.json()
        return HttpResponse.json({
          objectType: 'company',
          recordId: 'co_1',
          contactId: 'con_1',
          relationship: 'member_of',
          created: true,
        })
      }),
      http.post(`${BASE_URL}/v1/collect/alias`, async ({ request }) => {
        received.alias = await request.json()
        return HttpResponse.json({
          contactId: 'con_1',
          previousId: 'anon_1',
          previousKind: 'anonymous',
          mergedContactIds: ['con_anon'],
          contact: null,
        })
      }),
      http.post(`${BASE_URL}/v1/collect/batch`, async ({ request }) => {
        received.batch = await request.json()
        return HttpResponse.json({
          accepted: 1,
          rejected: 0,
          results: [{ index: 0, type: 'track', ok: true }],
        })
      })
    )

    const brew = createClient()
    const identified = await brew.collect.identify({
      email: 'ada@example.com',
      userId: 'usr_1',
      traits: { plan: 'pro' },
    })
    expect(identified.contactId).toBe('con_1')

    const tracked = await brew.collect.track(
      {
        event: 'checkout_completed',
        email: 'ada@example.com',
        properties: { amount: 99 },
      },
      { raw: true }
    )
    expect(tracked.status).toBe(202)
    expect(tracked.data.eventId).toBe('evt_1')

    const grouped = await brew.collect.group({
      groupId: 'co_1',
      email: 'ada@example.com',
      objectType: 'company',
      traits: { name: 'Acme' },
    })
    expect(grouped.recordId).toBe('co_1')

    const aliased = await brew.collect.alias({
      previousId: 'anon_1',
      userId: 'usr_1',
    })
    expect(aliased.mergedContactIds).toEqual(['con_anon'])

    const batched = await brew.collect.batch({
      batch: [
        {
          type: 'track',
          event: 'page_viewed',
          email: 'ada@example.com',
        },
      ],
    })
    expect(batched.accepted).toBe(1)
    expect(received.identify).toEqual({
      email: 'ada@example.com',
      userId: 'usr_1',
      traits: { plan: 'pro' },
    })
    expect(received.track).toEqual({
      event: 'checkout_completed',
      email: 'ada@example.com',
      properties: { amount: 99 },
    })
    expect(received.group).toEqual({
      groupId: 'co_1',
      email: 'ada@example.com',
      objectType: 'company',
      traits: { name: 'Acme' },
    })
    expect(received.alias).toEqual({
      previousId: 'anon_1',
      userId: 'usr_1',
    })
    expect(received.batch).toEqual({
      batch: [
        {
          type: 'track',
          event: 'page_viewed',
          email: 'ada@example.com',
        },
      ],
    })
  })

  it('supports objects.list, upsert, get, and delete', async () => {
    let listUrl: URL | undefined
    let upsertBody: unknown
    let getPath: string | undefined
    let deletePath: string | undefined

    server.use(
      http.get(`${BASE_URL}/v1/objects/:objectType`, ({ request }) => {
        listUrl = new URL(request.url)
        return HttpResponse.json({
          data: [],
          pagination: { limit: 10, cursor: null, hasMore: false },
        })
      }),
      http.post(`${BASE_URL}/v1/objects/:objectType`, async ({ request }) => {
        upsertBody = await request.json()
        return HttpResponse.json(
          {
            objectType: 'company',
            recordId: 'co_1',
            upsertResult: 'created',
            version: 1,
            object: {
              objectType: 'company',
              recordId: 'co_1',
              sourceNamespace: null,
              sourceKey: null,
              attributes: { name: 'Acme' },
              version: 1,
              createdAt: '2026-01-01T00:00:00Z',
              updatedAt: '2026-01-01T00:00:00Z',
            },
          },
          { status: 201 }
        )
      }),
      http.get(
        `${BASE_URL}/v1/objects/:objectType/:recordId`,
        ({ request }) => {
          getPath = new URL(request.url).pathname
          return HttpResponse.json({
            objectType: 'company',
            recordId: 'co/1',
            sourceNamespace: null,
            sourceKey: null,
            attributes: { name: 'Acme' },
            version: 1,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
          })
        }
      ),
      http.delete(
        `${BASE_URL}/v1/objects/:objectType/:recordId`,
        ({ request }) => {
          deletePath = new URL(request.url).pathname
          return HttpResponse.json({
            deleted: true,
            objectType: 'company',
            recordId: 'co/1',
          })
        }
      )
    )

    const brew = createClient()
    const listed = await brew.objects.list({
      objectType: 'company',
      search: 'acme',
      limit: 10,
      cursor: 'cur_1',
    })
    expect(listUrl?.pathname).toBe('/api/v1/objects/company')
    expect(listUrl?.searchParams.get('search')).toBe('acme')
    expect(listUrl?.searchParams.get('limit')).toBe('10')
    expect(listUrl?.searchParams.get('cursor')).toBe('cur_1')
    expect(listed.data).toEqual([])

    const upserted = await brew.objects.upsert({
      objectType: 'company',
      recordId: 'co_1',
      attributes: { name: 'Acme' },
    })
    expect(upsertBody).toEqual({
      recordId: 'co_1',
      attributes: { name: 'Acme' },
    })
    expect(upserted.upsertResult).toBe('created')

    const fetched = await brew.objects.get({
      objectType: 'company',
      recordId: 'co/1',
    })
    expect(getPath).toBe('/api/v1/objects/company/co%2F1')
    expect(fetched.recordId).toBe('co/1')

    const deleted = await brew.objects.delete({
      objectType: 'company',
      recordId: 'co/1',
    })
    expect(deletePath).toBe('/api/v1/objects/company/co%2F1')
    expect(deleted.deleted).toBe(true)
  })

  it('supports relationships.list, upsert, and delete', async () => {
    let listUrl: URL | undefined
    let upsertBody: unknown
    let deleteUrl: URL | undefined

    server.use(
      http.get(`${BASE_URL}/v1/relationships`, ({ request }) => {
        listUrl = new URL(request.url)
        return HttpResponse.json({
          data: [],
          pagination: { limit: 20, cursor: null, hasMore: false },
        })
      }),
      http.post(`${BASE_URL}/v1/relationships`, async ({ request }) => {
        upsertBody = await request.json()
        return HttpResponse.json({
          relationship: 'member_of',
          fromType: 'contact',
          fromId: 'con_1',
          toType: 'company',
          toId: 'co_1',
          upserted: true,
        })
      }),
      http.delete(`${BASE_URL}/v1/relationships`, ({ request }) => {
        deleteUrl = new URL(request.url)
        return HttpResponse.json({
          relationship: 'member_of',
          fromId: 'con_1',
          toId: 'co_1',
          deleted: true,
        })
      })
    )

    const brew = createClient()
    await brew.relationships.list({
      relationship: 'member_of',
      fromType: 'contact',
      fromId: 'con_1',
      toType: 'company',
      toId: 'co_1',
      limit: 20,
      cursor: 'cur_2',
    })
    expect(listUrl?.searchParams.get('relationship')).toBe('member_of')
    expect(listUrl?.searchParams.get('fromType')).toBe('contact')
    expect(listUrl?.searchParams.get('fromId')).toBe('con_1')
    expect(listUrl?.searchParams.get('toType')).toBe('company')
    expect(listUrl?.searchParams.get('toId')).toBe('co_1')
    expect(listUrl?.searchParams.get('limit')).toBe('20')
    expect(listUrl?.searchParams.get('cursor')).toBe('cur_2')

    const upserted = await brew.relationships.upsert({
      relationship: 'member_of',
      fromType: 'contact',
      fromId: 'con_1',
      toType: 'company',
      toId: 'co_1',
      properties: { role: 'owner' },
    })
    expect(upsertBody).toEqual({
      relationship: 'member_of',
      fromType: 'contact',
      fromId: 'con_1',
      toType: 'company',
      toId: 'co_1',
      properties: { role: 'owner' },
    })
    expect(upserted.relationship).toBe('member_of')
    expect(upserted.upserted).toBe(true)

    const deleted = await brew.relationships.delete({
      relationship: 'member_of',
      fromType: 'contact',
      fromId: 'con_1',
      toType: 'company',
      toId: 'co_1',
    })
    expect(deleteUrl?.searchParams.get('relationship')).toBe('member_of')
    expect(deleteUrl?.searchParams.get('fromType')).toBe('contact')
    expect(deleteUrl?.searchParams.get('fromId')).toBe('con_1')
    expect(deleteUrl?.searchParams.get('toType')).toBe('company')
    expect(deleteUrl?.searchParams.get('toId')).toBe('co_1')
    expect(deleted.deleted).toBe(true)
  })

  it('supports query.run, query.batch, query.funnel, search.run, schema.get, and schema.patch', async () => {
    const idempotencyHeaders: Array<string | null> = []

    server.use(
      http.post(`${BASE_URL}/v1/query`, ({ request }) => {
        idempotencyHeaders.push(request.headers.get('idempotency-key'))
        return HttpResponse.json({
          result: { count: 42 },
        })
      }),
      http.post(`${BASE_URL}/v1/query/batch`, ({ request }) => {
        idempotencyHeaders.push(request.headers.get('idempotency-key'))
        return HttpResponse.json({
          succeeded: 1,
          failed: 0,
          results: [{ index: 0, id: 'q1', ok: true, result: { count: 42 } }],
        })
      }),
      http.post(`${BASE_URL}/v1/query/funnel`, ({ request }) => {
        idempotencyHeaders.push(request.headers.get('idempotency-key'))
        return HttpResponse.json({
          steps: [],
          overallConversionRate: 0.5,
        })
      }),
      http.post(`${BASE_URL}/v1/search`, ({ request }) => {
        idempotencyHeaders.push(request.headers.get('idempotency-key'))
        return HttpResponse.json({
          data: [],
          pagination: { limit: 10, cursor: null, hasMore: false },
          totalMatched: 0,
          warnings: [],
        })
      }),
      http.get(`${BASE_URL}/v1/schema`, () =>
        HttpResponse.json({
          generation: 1,
          brandTimeZone: 'UTC',
          objects: [],
          edges: [],
          audiences: [],
          eventKinds: [],
        })
      ),
      http.patch(`${BASE_URL}/v1/schema`, async ({ request }) => {
        const body = (await request.json()) as {
          readonly brandTimeZone?: string
        }
        return HttpResponse.json({
          generation: 2,
          brandTimeZone: body.brandTimeZone ?? 'UTC',
          objects: [],
          edges: [],
          audiences: [],
          eventKinds: [],
        })
      })
    )

    const brew = createClient()
    const queryResult = await brew.query.run({
      query: { mode: 'count', target: 'contact' },
    })
    expect(queryResult.result).toEqual({ count: 42 })

    const batchResult = await brew.query.batch({
      queries: [{ id: 'q1', query: { mode: 'count', target: 'contact' } }],
    })
    expect(batchResult.succeeded).toBe(1)
    expect(batchResult.results).toHaveLength(1)

    const funnelResult = await brew.query.funnel({
      steps: [
        { name: 'Signup', eventKind: 'user_signed_up' },
        { name: 'Purchase', eventKind: 'purchase' },
      ],
    })
    expect(funnelResult.overallConversionRate).toBe(0.5)

    const searchResult = await brew.search.run({
      query: 'ada',
      target: 'contact',
      searchMode: 'fuzzy',
      limit: 10,
    })
    expect(searchResult.totalMatched).toBe(0)

    expect(idempotencyHeaders).toEqual([null, null, null, null])

    const schema = await brew.schema.get()
    expect(schema.generation).toBe(1)

    const patched = await brew.schema.patch({
      expectedGeneration: 1,
      brandTimeZone: 'America/New_York',
    })
    expect(patched.generation).toBe(2)
    expect(patched.brandTimeZone).toBe('America/New_York')
  })

  it('does not auto-retry keyless POST read routes by default', async () => {
    let attempts = 0
    server.use(
      http.post(`${BASE_URL}/v1/query`, () => {
        attempts += 1
        return HttpResponse.json(
          {
            error: {
              code: 'SERVICE_UNAVAILABLE',
              type: 'service_unavailable',
              message: 'Temporarily unavailable',
            },
          },
          { status: 503 }
        )
      })
    )

    const brew = createBrewClient({
      apiKey: 'brew_test_cdp',
      baseUrl: BASE_URL,
      maxRetries: 2,
    })

    await expect(
      brew.query.run({ query: { mode: 'count', target: 'contact' } })
    ).rejects.toMatchObject({ status: 503 })
    expect(attempts).toBe(1)
  })
})
