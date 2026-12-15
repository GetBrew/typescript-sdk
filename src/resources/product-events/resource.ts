import type { components } from '../../generated/openapi-types'
import { type HttpClient, unwrapResponse } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

type Schemas = components['schemas']
export type ProductEventTrackInput = Readonly<
  Schemas['ProductEventTrackInput'] &
    ({ userId: string } | { anonymousId: string })
>
export type ProductEventBatchInput = Readonly<
  Omit<Schemas['ProductEventBatchInput'], 'events'> & {
    events: ReadonlyArray<ProductEventTrackInput>
  }
>
export type ProductEventIdentifyInput = Readonly<
  Schemas['ProductEventIdentifyInput']
>
export type ProductEventIdentityTokenInput = Readonly<
  Schemas['ProductEventIdentityTokenInput']
>
export type ProductEventReceipt = Schemas['ProductEventReceipt']
export type ProductEventIdentityToken = Schemas['ProductEventIdentityToken']

function method<Input, Result>(
  request: (
    input: Input,
    options: RequestOptions
  ) => Promise<BrewRawResponse<Result>>
) {
  function send(
    input: Input,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<Result>>
  function send(input: Input, options?: RequestOptions): Promise<Result>
  async function send(
    input: Input,
    options: RequestOptions = {}
  ): Promise<Result | BrewRawResponse<Result>> {
    return unwrapResponse(await request(input, options), options)
  }
  return send
}

export function createProductEventsResource(client: HttpClient) {
  return {
    track: method<ProductEventTrackInput, ProductEventReceipt>(
      (body, options) =>
        client.request({
          method: 'POST',
          path: '/v1/product-events',
          body,
          options,
        })
    ),
    trackBatch: method<ProductEventBatchInput, ProductEventReceipt>(
      (body, options) =>
        client.request({
          method: 'POST',
          path: '/v1/product-events/batch',
          body,
          options,
        })
    ),
    identify: method<ProductEventIdentifyInput, ProductEventReceipt>(
      (body, options) =>
        client.request({
          method: 'POST',
          path: '/v1/product-events/identify',
          body,
          options,
        })
    ),
    createIdentityToken: method<
      ProductEventIdentityTokenInput,
      ProductEventIdentityToken
    >((body, options) =>
      client.request({
        method: 'POST',
        path: '/v1/product-events/identity-token',
        body,
        options,
        idempotency: 'none',
        defaultMaxRetries: 0,
      })
    ),
  } as const
}
export type ProductEventsResource = ReturnType<
  typeof createProductEventsResource
>
