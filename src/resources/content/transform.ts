import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

import type { ContentTransformRequest, ContentTransformResponse } from './types'

export type { ContentTransformRequest, ContentTransformResponse }

export const TRANSFORM_DEFAULT_TIMEOUT_MS = 300_000

export function createTransform(client: HttpClient) {
  function transform(
    input: ContentTransformRequest,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<ContentTransformResponse>>
  function transform(
    input: ContentTransformRequest,
    options?: RequestOptions
  ): Promise<ContentTransformResponse>
  async function transform(
    input: ContentTransformRequest,
    options?: RequestOptions
  ): Promise<
    ContentTransformResponse | BrewRawResponse<ContentTransformResponse>
  > {
    const response = await client.request<ContentTransformResponse>({
      method: 'POST',
      path: '/v1/content/transform',
      body: input,
      ...(input.operation === 'optimize'
        ? {}
        : { defaultTimeoutMs: TRANSFORM_DEFAULT_TIMEOUT_MS }),
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }
  return transform
}
