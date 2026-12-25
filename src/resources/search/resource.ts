import type { components } from '../../generated/openapi-types'
import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

export type SearchDataInput = components['schemas']['CdpDataSearchRequest']
export type SearchDataResponse = components['schemas']['CdpDataSearchResponse']

export function createSearchResource(client: HttpClient) {
  function run(
    input: SearchDataInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<SearchDataResponse>>
  function run(
    input: SearchDataInput,
    options?: RequestOptions
  ): Promise<SearchDataResponse>
  async function run(
    input: SearchDataInput,
    options?: RequestOptions
  ): Promise<SearchDataResponse | BrewRawResponse<SearchDataResponse>> {
    const response = await client.request<SearchDataResponse>({
      method: 'POST',
      path: '/v1/search',
      body: input,
      idempotency: 'none',
      defaultMaxRetries: 0,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  return {
    run,
  }
}

export type SearchResource = ReturnType<typeof createSearchResource>
