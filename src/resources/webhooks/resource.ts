import { unwrapResponse, type HttpClient } from '../../core/http'
import { resourceMethod } from '../../core/resource-method'
import type { BrewRawResponse, RequestOptions } from '../../types'
import type * as T from './types'
import { verifyWebhook } from './verify'

export function createWebhooksResource(client: HttpClient) {
  function list(
    input: T.WebhookListInput | undefined,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<T.ListWebhooksResponse>>
  function list(
    input?: T.WebhookListInput,
    options?: RequestOptions
  ): Promise<T.ListWebhooksResponse>
  async function list(
    input: T.WebhookListInput = {},
    options?: RequestOptions
  ): Promise<T.ListWebhooksResponse | BrewRawResponse<T.ListWebhooksResponse>> {
    return unwrapResponse(
      await client.request<T.ListWebhooksResponse>({
        method: 'GET',
        path: '/v1/webhooks',
        query: { limit: input.limit, cursor: input.cursor },
        ...(options ? { options } : {}),
      }),
      options
    )
  }
  function replay(
    webhookId: string,
    eventId: string,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<T.ReplayWebhookResponse>>
  function replay(
    webhookId: string,
    eventId: string,
    options?: RequestOptions
  ): Promise<T.ReplayWebhookResponse>
  async function replay(
    webhookId: string,
    eventId: string,
    options?: RequestOptions
  ): Promise<
    T.ReplayWebhookResponse | BrewRawResponse<T.ReplayWebhookResponse>
  > {
    return unwrapResponse(
      await client.request<T.ReplayWebhookResponse>({
        method: 'POST',
        path: `/v1/webhooks/${encodeURIComponent(webhookId)}/events/${encodeURIComponent(eventId)}/replay`,
        body: {},
        ...(options ? { options } : {}),
      }),
      options
    )
  }
  return {
    list,
    verify: verifyWebhook,
    create: resourceMethod<T.CreateWebhookInput, T.CreateWebhookResponse>(
      client,
      (input) => ({ method: 'POST', path: '/v1/webhooks', body: input })
    ),
    get: resourceMethod<string, T.GetWebhookResponse>(client, (input) => ({
      method: 'GET',
      path: `/v1/webhooks/${encodeURIComponent(input)}`,
    })),
    update: resourceMethod<T.UpdateWebhookInput, T.UpdateWebhookResponse>(
      client,
      ({ webhookId, ...body }) => ({
        method: 'PATCH',
        path: `/v1/webhooks/${encodeURIComponent(webhookId)}`,
        body,
      })
    ),
    delete: resourceMethod<string, T.DeleteWebhookResponse>(
      client,
      (input) => ({
        method: 'DELETE',
        path: `/v1/webhooks/${encodeURIComponent(input)}`,
      })
    ),
    rotateSecret: resourceMethod<string, T.RotateSecretWebhookResponse>(
      client,
      (input) => ({
        method: 'POST',
        path: `/v1/webhooks/${encodeURIComponent(input)}/rotate-secret`,
        body: {},
      })
    ),
    events: resourceMethod<T.WebhookEventsInput, T.EventsWebhookResponse>(
      client,
      (input) => ({
        method: 'GET',
        path: `/v1/webhooks/${encodeURIComponent(input.webhookId)}/events`,
        query: { limit: input.limit, cursor: input.cursor },
      })
    ),
    attempts: resourceMethod<T.WebhookAttemptsInput, T.AttemptsWebhookResponse>(
      client,
      (input) => ({
        method: 'GET',
        path: `/v1/webhooks/${encodeURIComponent(input.webhookId)}/events/${encodeURIComponent(input.eventId)}/attempts`,
        query: { limit: input.limit, cursor: input.cursor },
      })
    ),
    replay,
    test: resourceMethod<T.WebhookTestInput, T.TestWebhookResponse>(
      client,
      (input) => ({
        method: 'POST',
        path: `/v1/webhooks/${encodeURIComponent(input.webhookId)}/test`,
        body: { type: input.type },
      })
    ),
  }
}
export type WebhooksResource = ReturnType<typeof createWebhooksResource>
