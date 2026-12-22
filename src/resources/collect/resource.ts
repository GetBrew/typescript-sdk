import type { components } from '../../generated/openapi-types'
import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

export type CollectIdentifyInput =
  components['schemas']['CdpCollectIdentifyRequest']
export type CollectIdentifyResponse =
  components['schemas']['CdpCollectIdentifyResponse']

export type CollectTrackInput = components['schemas']['CdpCollectTrackRequest']
export type CollectTrackResponse =
  components['schemas']['CdpCollectTrackResponse']

export type CollectGroupInput = components['schemas']['CdpCollectGroupRequest']
export type CollectGroupResponse =
  components['schemas']['CdpCollectGroupResponse']

export type CollectAliasInput = components['schemas']['CdpCollectAliasRequest']
export type CollectAliasResponse =
  components['schemas']['CdpCollectAliasResponse']

export type CollectBatchInput = components['schemas']['CdpCollectBatchRequest']
export type CollectBatchResponse =
  components['schemas']['CdpCollectBatchResponse']

export function createCollectResource(client: HttpClient) {
  function identify(
    input: CollectIdentifyInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<CollectIdentifyResponse>>
  function identify(
    input: CollectIdentifyInput,
    options?: RequestOptions
  ): Promise<CollectIdentifyResponse>
  async function identify(
    input: CollectIdentifyInput,
    options?: RequestOptions
  ): Promise<
    CollectIdentifyResponse | BrewRawResponse<CollectIdentifyResponse>
  > {
    const response = await client.request<CollectIdentifyResponse>({
      method: 'POST',
      path: '/v1/collect/identify',
      body: input,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function track(
    input: CollectTrackInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<CollectTrackResponse>>
  function track(
    input: CollectTrackInput,
    options?: RequestOptions
  ): Promise<CollectTrackResponse>
  async function track(
    input: CollectTrackInput,
    options?: RequestOptions
  ): Promise<CollectTrackResponse | BrewRawResponse<CollectTrackResponse>> {
    const response = await client.request<CollectTrackResponse>({
      method: 'POST',
      path: '/v1/collect/track',
      body: input,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function group(
    input: CollectGroupInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<CollectGroupResponse>>
  function group(
    input: CollectGroupInput,
    options?: RequestOptions
  ): Promise<CollectGroupResponse>
  async function group(
    input: CollectGroupInput,
    options?: RequestOptions
  ): Promise<CollectGroupResponse | BrewRawResponse<CollectGroupResponse>> {
    const response = await client.request<CollectGroupResponse>({
      method: 'POST',
      path: '/v1/collect/group',
      body: input,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function alias(
    input: CollectAliasInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<CollectAliasResponse>>
  function alias(
    input: CollectAliasInput,
    options?: RequestOptions
  ): Promise<CollectAliasResponse>
  async function alias(
    input: CollectAliasInput,
    options?: RequestOptions
  ): Promise<CollectAliasResponse | BrewRawResponse<CollectAliasResponse>> {
    const response = await client.request<CollectAliasResponse>({
      method: 'POST',
      path: '/v1/collect/alias',
      body: input,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function batch(
    input: CollectBatchInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<CollectBatchResponse>>
  function batch(
    input: CollectBatchInput,
    options?: RequestOptions
  ): Promise<CollectBatchResponse>
  async function batch(
    input: CollectBatchInput,
    options?: RequestOptions
  ): Promise<CollectBatchResponse | BrewRawResponse<CollectBatchResponse>> {
    const response = await client.request<CollectBatchResponse>({
      method: 'POST',
      path: '/v1/collect/batch',
      body: input,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  return {
    identify,
    track,
    group,
    alias,
    batch,
  }
}

export type CollectResource = ReturnType<typeof createCollectResource>
