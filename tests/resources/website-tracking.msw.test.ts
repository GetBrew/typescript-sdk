import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { createBrewClient } from '../../src/index'
import { server } from '../msw/server'

const RUNS = 'https://brew.new/api/v1/website-tracking/runs'

type Seen = {
  readonly method: string
  readonly path: string
  readonly query: Record<string, string>
  readonly body: unknown
  readonly idempotencyKey: string | null
}

function setup() {
  const seen: Array<Seen> = []
  const record = async ({ request }: { request: Request }) => {
    const url = new URL(request.url)
    const text = await request.text()
    seen.push({
      method: request.method,
      path: url.pathname.replace('/api/v1/website-tracking', ''),
      query: Object.fromEntries(url.searchParams),
      body: text === '' ? undefined : JSON.parse(text),
      idempotencyKey: request.headers.get('idempotency-key'),
    })
    return HttpResponse.json({ ok: true, runId: 'run/1', status: 'queued' })
  }
  server.use(http.all(RUNS, record), http.all(`${RUNS}/*`, record))
  const brew = createBrewClient({ apiKey: 'brew_test_wt', maxRetries: 0 })
  return { seen, tracking: brew.websiteTracking }
}

describe('websiteTracking', () => {
  it('sends every read with its filters and an encoded run id', async () => {
    const { seen, tracking } = setup()
    const runId = 'run/1'

    await tracking.listRuns({
      preset: 'signup',
      outcome: 'failed',
      collectionState: 'active',
      domain: 'example.com',
      limit: 5,
      cursor: 'c1',
    })
    await tracking.getRun({ runId, include: ['artifacts', 'emails'] })
    await tracking.listArtifacts({
      runId,
      stage: 'pricing',
      kind: 'screenshot',
      limit: 5,
      cursor: 'c2',
    })
    await tracking.getInsights({ runId, version: 2 })
    await tracking.listEmails({
      runId,
      stage: 'sequence',
      limit: 5,
      cursor: 'c3',
    })

    expect(
      seen.map(({ method, path, query }) => ({ method, path, query }))
    ).toEqual([
      {
        method: 'GET',
        path: '/runs',
        query: {
          preset: 'signup',
          outcome: 'failed',
          collectionState: 'active',
          domain: 'example.com',
          limit: '5',
          cursor: 'c1',
        },
      },
      {
        method: 'GET',
        path: '/runs/run%2F1',
        query: { include: 'artifacts,emails' },
      },
      {
        method: 'GET',
        path: '/runs/run%2F1/artifacts',
        query: {
          stage: 'pricing',
          kind: 'screenshot',
          limit: '5',
          cursor: 'c2',
        },
      },
      {
        method: 'GET',
        path: '/runs/run%2F1/insights',
        query: { version: '2' },
      },
      {
        method: 'GET',
        path: '/runs/run%2F1/emails',
        query: { stage: 'sequence', limit: '5', cursor: 'c3' },
      },
    ])
  })

  it('sends every write with its body and idempotency key', async () => {
    const { seen, tracking } = setup()
    const runId = 'run/1'

    await tracking.createRun(
      { url: 'https://example.com', preset: 'signup' },
      { idempotencyKey: 'create-1' }
    )
    await tracking.retryRun({ runId }, { idempotencyKey: 'retry-1' })
    await tracking.cancelRun({ runId }, { idempotencyKey: 'cancel-1' })
    await tracking.setCollection(
      { runId, collectionState: 'paused' },
      { idempotencyKey: 'collection-1' }
    )
    const refreshed = await tracking.refreshInsights(
      { runId },
      { raw: true, idempotencyKey: 'refresh-1' }
    )

    expect(
      seen.map(({ method, path, body, idempotencyKey }) => ({
        method,
        path,
        body,
        idempotencyKey,
      }))
    ).toEqual([
      {
        method: 'POST',
        path: '/runs',
        body: { url: 'https://example.com', preset: 'signup' },
        idempotencyKey: 'create-1',
      },
      {
        method: 'POST',
        path: '/runs/run%2F1/retry',
        body: undefined,
        idempotencyKey: 'retry-1',
      },
      {
        method: 'POST',
        path: '/runs/run%2F1/cancel',
        body: undefined,
        idempotencyKey: 'cancel-1',
      },
      {
        method: 'POST',
        path: '/runs/run%2F1/collection',
        body: { collectionState: 'paused' },
        idempotencyKey: 'collection-1',
      },
      {
        method: 'POST',
        path: '/runs/run%2F1/insights/refresh',
        body: undefined,
        idempotencyKey: 'refresh-1',
      },
    ])
    expect(refreshed.data.ok).toBe(true)
  })
})
