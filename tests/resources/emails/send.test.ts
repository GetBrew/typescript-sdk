import { http, HttpResponse } from 'msw'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  createSendEmail,
  type SendEmailCampaignResponse,
  type SendEmailInput,
} from '../../../src/resources/emails/send'
import { makeTestHttpClient } from '../../helpers/http-client'
import { server } from '../../msw/server'

describe('emails.send', () => {
  it('queues a Gmail campaign from a connected mailbox with a deadline', async () => {
    let body: unknown
    server.use(
      http.post('https://brew.new/api/v1/sends', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(
          {
            status: 'queued',
            sendId: 'send_gmail',
          } satisfies SendEmailCampaignResponse,
          { status: 202 }
        )
      })
    )
    const input = {
      emailId: 'email_123',
      subject: 'For our subscribers',
      audienceId: 'aud_123',
      delivery: { provider: 'gmail', connectionId: 'connection_123' },
      stopAt: '2099-01-01T00:00:00.000Z',
    } satisfies SendEmailInput
    expectTypeOf<
      typeof input & { domainId: string }
    >().not.toExtend<SendEmailInput>()
    const { client } = makeTestHttpClient()
    const result = await createSendEmail(client)(input)
    expect(body).toEqual(input)
    expect(result).toEqual({ status: 'queued', sendId: 'send_gmail' })
  })

  it('sends POST /v1/sends with audience mode and returns the accepted response', async () => {
    let capturedRequest: Request | undefined
    let capturedBody: unknown
    server.use(
      http.post('https://brew.new/api/v1/sends', async ({ request }) => {
        capturedRequest = request.clone()
        capturedBody = await request.json()
        return HttpResponse.json(
          {
            status: 'queued',
            sendId: 'send_123',
          } satisfies SendEmailCampaignResponse,
          { status: 202 }
        )
      })
    )

    const { client } = makeTestHttpClient()
    const send = createSendEmail(client)

    const result = await send({
      emailId: 'email_123',
      domainId: 'domain_123',
      subject: 'Welcome to Brew',
      previewText: 'Quick intro',
      replyTo: 'hello@example.com',
      audienceId: 'aud_123',
    })

    expect(new URL(capturedRequest!.url).pathname).toBe('/api/v1/sends')
    expect(capturedRequest?.method).toBe('POST')
    expect(capturedBody).toEqual({
      emailId: 'email_123',
      domainId: 'domain_123',
      subject: 'Welcome to Brew',
      previewText: 'Quick intro',
      replyTo: 'hello@example.com',
      audienceId: 'aud_123',
    })
    expect(capturedRequest?.headers.get('idempotency-key')).toBeTruthy()
    expect(result).toEqual({
      status: 'queued',
      sendId: 'send_123',
    })
  })

  it('uses a caller provided idempotency key and supports manual emails plus scheduling', async () => {
    let capturedRequest: Request | undefined
    let capturedBody: unknown
    server.use(
      http.post('https://brew.new/api/v1/sends', async ({ request }) => {
        capturedRequest = request.clone()
        capturedBody = await request.json()
        return HttpResponse.json(
          {
            status: 'scheduled',
            sendId: 'send_456',
            scheduledAt: '2099-01-01T00:00:00.000Z',
          } satisfies SendEmailCampaignResponse,
          { status: 202 }
        )
      })
    )

    const { client } = makeTestHttpClient()
    const send = createSendEmail(client)

    const result = await send(
      {
        emailId: 'email_456',
        domainId: 'domain_456',
        subject: 'Scheduled launch',
        audienceId: 'audience_456',
        scheduledAt: '2099-01-01T00:00:00.000Z',
      },
      { idempotencyKey: 'send-001' }
    )

    expect(capturedBody).toEqual({
      emailId: 'email_456',
      domainId: 'domain_456',
      subject: 'Scheduled launch',
      audienceId: 'audience_456',
      scheduledAt: '2099-01-01T00:00:00.000Z',
    })
    expect(capturedRequest?.headers.get('idempotency-key')).toBe('send-001')
    expect(result).toEqual({
      status: 'scheduled',
      sendId: 'send_456',
      scheduledAt: '2099-01-01T00:00:00.000Z',
    })
  })

  it('test mode: POSTs /v1/sends with { test: true } and returns the synchronous { status:completed, recipient }', async () => {
    let captured: Request | undefined
    let body: unknown
    server.use(
      http.post('https://brew.new/api/v1/sends', async ({ request }) => {
        captured = request.clone()
        body = await request.json()
        return HttpResponse.json(
          { status: 'completed', recipient: 'qa@example.com' },
          { status: 200 }
        )
      })
    )

    const { client } = makeTestHttpClient()
    const send = createSendEmail(client)

    const result = await send({
      test: true,
      emailId: 'eml_1',
      subject: 'Preview',
      to: 'qa@example.com',
    })

    expect(new URL(captured!.url).pathname).toBe('/api/v1/sends')
    expect(body).toEqual({
      test: true,
      emailId: 'eml_1',
      subject: 'Preview',
      to: 'qa@example.com',
    })
    expect(result.status).toBe('completed')
    if (result.status === 'completed') {
      expect(result.recipient).toBe('qa@example.com')
    }
  })
})
