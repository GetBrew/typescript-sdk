import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createBrewClient } from '../src'
import { server } from './msw/server'

const endpoint = 'https://brew.new/api/v1/product-events'
const clientId = 'brew_client_0123456789abcdef0123456789abcdef'
const userId = 'usr_1'
const event = { event: 'project.created', userId, properties: { seats: 3 } }
const receipt = {
  accepted: 1,
  duplicates: 0,
  rejected: 0,
  results: [{ index: 0, status: 'accepted' }],
}

describe('product events', () => {
  it('uses scoped server credentials, stable POST replay keys and per-item receipts', async () => {
    const attempts: Array<string | null> = []
    const bodies: Array<unknown> = []
    server.use(
      http.post(
        /\/product-events(?:\/(batch|identify))?$/,
        async ({ request }) => {
          expect(request.headers.get('Authorization')).toBe('Bearer brew_test')
          expect(request.headers.get('X-Brand-Id')).toBe('brand_a')
          attempts.push(request.headers.get('Idempotency-Key'))
          bodies.push(await request.json())
          if (attempts.length === 1)
            return new HttpResponse(null, { status: 503 })
          if (request.url === endpoint + '/batch')
            return HttpResponse.json({
              ...receipt,
              duplicates: 1,
              rejected: 1,
              results: [
                ...receipt.results,
                { index: 1, status: 'duplicate' },
                { index: 2, status: 'rejected', code: 'INVALID_EVENT' },
              ],
            })
          return HttpResponse.json(receipt, {
            headers: { 'x-request-id': 'req_a' },
          })
        }
      )
    )
    const brew = createBrewClient({ apiKey: 'brew_test' }).withBrand('brand_a')
    const result = await brew.productEvents.track(event, {
      raw: true,
      idempotencyKey: 'evt_key',
    })
    expect(result).toMatchObject({
      status: 200,
      data: receipt,
      requestId: 'req_a',
    })
    const events = [event, event, { ...event, event: 'bad' }]
    const batch = await brew.productEvents.trackBatch({ events })
    expect(batch.results[2]?.code).toBe('INVALID_EVENT')
    const identity = {
      userId,
      email: 'ada@example.com',
      traits: { plan: 'trial' },
    }
    expect(await brew.productEvents.identify(identity)).toEqual(receipt)
    expect(bodies).toEqual([event, event, { events }, identity])
    expect(attempts).toEqual([
      'evt_key',
      'evt_key',
      expect.any(String),
      expect.any(String),
    ])
  })

  it('issues identity credentials once without replaying the token', async () => {
    const input = {
      clientId,
      userId,
      anonymousId: 'anon_1',
      sessionId: 'session_1',
    }
    const token = { token: 'opaque', expiresAt: new Date().toISOString() }
    let count = 0
    server.use(
      http.post(endpoint + '/identity-token', async ({ request }) => {
        count++
        expect(request.headers.get('Idempotency-Key')).toBeNull()
        expect(await request.json()).toEqual(input)
        if (count === 1) return new HttpResponse(null, { status: 503 })
        return HttpResponse.json(token)
      })
    )
    const brew = createBrewClient({ apiKey: 'brew_test' })
    await expect(
      brew.productEvents.createIdentityToken(input)
    ).rejects.toMatchObject({ status: 503 })
    expect(count).toBe(1)
    expect(await brew.productEvents.createIdentityToken(input)).toEqual(token)
  })
})
