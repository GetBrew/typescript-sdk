import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

import type { ContentAnimationRequest, ContentAnimationResponse } from './types'

export type { ContentAnimationRequest, ContentAnimationResponse }

export const ANIMATION_DEFAULT_TIMEOUT_MS = 800_000

export function createAnimation(client: HttpClient) {
  function animation(
    input: ContentAnimationRequest,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<ContentAnimationResponse>>
  function animation(
    input: ContentAnimationRequest,
    options?: RequestOptions
  ): Promise<ContentAnimationResponse>
  async function animation(
    input: ContentAnimationRequest,
    options?: RequestOptions
  ): Promise<
    ContentAnimationResponse | BrewRawResponse<ContentAnimationResponse>
  > {
    const response = await client.request<ContentAnimationResponse>({
      method: 'POST',
      path: '/v1/content/animation',
      body: input,
      defaultTimeoutMs: ANIMATION_DEFAULT_TIMEOUT_MS,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }
  return animation
}
