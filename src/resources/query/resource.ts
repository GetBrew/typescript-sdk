import type { components } from '../../generated/openapi-types'
import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

export type CdpDataQuery = components['schemas']['CdpDataQuery']
export type CdpFilterNode = components['schemas']['CdpFilterNode']
export type CdpTimeWindow = components['schemas']['CdpTimeWindow']
export type CdpFieldPredicate = components['schemas']['CdpFieldPredicate']

export type QueryDataInput = components['schemas']['CdpDataQueryRequest']
export type QueryDataResponse = components['schemas']['CdpDataQueryResponse']

export type QueryDataBatchInput =
  components['schemas']['CdpDataQueryBatchRequest']
export type QueryDataBatchResponse =
  components['schemas']['CdpDataQueryBatchResponse']

export type QueryFunnelInput = components['schemas']['CdpDataFunnelRequest']
export type QueryFunnelResponse = components['schemas']['CdpDataFunnelResponse']

export function createQueryResource(client: HttpClient) {
  function run(
    input: QueryDataInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<QueryDataResponse>>
  function run(
    input: QueryDataInput,
    options?: RequestOptions
  ): Promise<QueryDataResponse>
  async function run(
    input: QueryDataInput,
    options?: RequestOptions
  ): Promise<QueryDataResponse | BrewRawResponse<QueryDataResponse>> {
    const response = await client.request<QueryDataResponse>({
      method: 'POST',
      path: '/v1/query',
      body: input,
      idempotency: 'none',
      defaultMaxRetries: 0,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function batch(
    input: QueryDataBatchInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<QueryDataBatchResponse>>
  function batch(
    input: QueryDataBatchInput,
    options?: RequestOptions
  ): Promise<QueryDataBatchResponse>
  async function batch(
    input: QueryDataBatchInput,
    options?: RequestOptions
  ): Promise<QueryDataBatchResponse | BrewRawResponse<QueryDataBatchResponse>> {
    const response = await client.request<QueryDataBatchResponse>({
      method: 'POST',
      path: '/v1/query/batch',
      body: input,
      idempotency: 'none',
      defaultMaxRetries: 0,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function funnel(
    input: QueryFunnelInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<QueryFunnelResponse>>
  function funnel(
    input: QueryFunnelInput,
    options?: RequestOptions
  ): Promise<QueryFunnelResponse>
  async function funnel(
    input: QueryFunnelInput,
    options?: RequestOptions
  ): Promise<QueryFunnelResponse | BrewRawResponse<QueryFunnelResponse>> {
    const response = await client.request<QueryFunnelResponse>({
      method: 'POST',
      path: '/v1/query/funnel',
      body: input,
      idempotency: 'none',
      defaultMaxRetries: 0,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  return {
    run,
    batch,
    funnel,
  }
}

export type QueryResource = ReturnType<typeof createQueryResource>
