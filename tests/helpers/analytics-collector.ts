import { http } from 'msw'
import { vi } from 'vitest'

import type { AnalyticsEvent } from '../../src/analytics'
import { server } from '../msw/server'

type AnalyticsBatch = {
  readonly request: Request
  readonly body: string
  readonly events: Array<AnalyticsEvent>
}

export function mockAnalyticsCollector() {
  const requests: Array<AnalyticsBatch> = []
  const respond = vi.fn<
    (batch: AnalyticsBatch) => Response | Promise<Response>
  >(() => Response.json({ rejected: 0 }))
  server.use(
    http.post('https://brew.new/api/collect/v1/events', async ({ request }) => {
      const body = await request.text()
      const { events } = JSON.parse(body) as { events: Array<AnalyticsEvent> }
      const batch = { request, body, events }
      requests.push(batch)
      return respond(batch)
    })
  )
  return { requests, respond }
}
