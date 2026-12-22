import type { components, operations } from '../../generated/openapi-types'
import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

export type ListObjectsInput = {
  readonly objectType: string
} & Readonly<NonNullable<operations['listCdpObjects']['parameters']['query']>>

export type ListObjectsResponse =
  components['schemas']['CdpObjectsListResponse']

export type UpsertObjectInput = {
  readonly objectType: string
} & Readonly<components['schemas']['CdpObjectUpsertRequest']>

export type UpsertObjectResponse =
  components['schemas']['CdpObjectUpsertResponse']

export type GetObjectInput = {
  readonly objectType: string
  readonly recordId: string
}

export type GetObjectResponse = components['schemas']['CdpObjectRecord']

export type DeleteObjectInput = {
  readonly objectType: string
  readonly recordId: string
}

export type DeleteObjectResponse =
  components['schemas']['CdpObjectDeleteResponse']

export function createObjectsResource(client: HttpClient) {
  function list(
    input: ListObjectsInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<ListObjectsResponse>>
  function list(
    input: ListObjectsInput,
    options?: RequestOptions
  ): Promise<ListObjectsResponse>
  async function list(
    input: ListObjectsInput,
    options?: RequestOptions
  ): Promise<ListObjectsResponse | BrewRawResponse<ListObjectsResponse>> {
    const response = await client.request<ListObjectsResponse>({
      method: 'GET',
      path: `/v1/objects/${encodeURIComponent(input.objectType)}`,
      query: {
        search: input.search,
        limit: input.limit,
        cursor: input.cursor,
      },
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function upsert(
    input: UpsertObjectInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<UpsertObjectResponse>>
  function upsert(
    input: UpsertObjectInput,
    options?: RequestOptions
  ): Promise<UpsertObjectResponse>
  async function upsert(
    input: UpsertObjectInput,
    options?: RequestOptions
  ): Promise<UpsertObjectResponse | BrewRawResponse<UpsertObjectResponse>> {
    const { objectType, ...body } = input
    const response = await client.request<UpsertObjectResponse>({
      method: 'POST',
      path: `/v1/objects/${encodeURIComponent(objectType)}`,
      body,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function get(
    input: GetObjectInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<GetObjectResponse>>
  function get(
    input: GetObjectInput,
    options?: RequestOptions
  ): Promise<GetObjectResponse>
  async function get(
    input: GetObjectInput,
    options?: RequestOptions
  ): Promise<GetObjectResponse | BrewRawResponse<GetObjectResponse>> {
    const response = await client.request<GetObjectResponse>({
      method: 'GET',
      path: `/v1/objects/${encodeURIComponent(input.objectType)}/${encodeURIComponent(input.recordId)}`,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function deleteObject(
    input: DeleteObjectInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<DeleteObjectResponse>>
  function deleteObject(
    input: DeleteObjectInput,
    options?: RequestOptions
  ): Promise<DeleteObjectResponse>
  async function deleteObject(
    input: DeleteObjectInput,
    options?: RequestOptions
  ): Promise<DeleteObjectResponse | BrewRawResponse<DeleteObjectResponse>> {
    const response = await client.request<DeleteObjectResponse>({
      method: 'DELETE',
      path: `/v1/objects/${encodeURIComponent(input.objectType)}/${encodeURIComponent(input.recordId)}`,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  return {
    list,
    upsert,
    get,
    delete: deleteObject,
  }
}

export type ObjectsResource = ReturnType<typeof createObjectsResource>
