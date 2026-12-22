import type { components, operations } from '../../generated/openapi-types'
import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

export type ListRelationshipsInput = Readonly<
  NonNullable<operations['listCdpRelationships']['parameters']['query']>
>

export type ListRelationshipsResponse =
  components['schemas']['CdpRelationshipsListResponse']

export type UpsertRelationshipInput =
  components['schemas']['CdpRelationshipUpsertRequest']

export type UpsertRelationshipResponse =
  components['schemas']['CdpRelationshipUpsertResponse']

export type DeleteRelationshipInput = Readonly<
  operations['deleteCdpRelationship']['parameters']['query']
>

export type DeleteRelationshipResponse =
  components['schemas']['CdpRelationshipDeleteResponse']

export function createRelationshipsResource(client: HttpClient) {
  function list(
    input: ListRelationshipsInput | undefined,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<ListRelationshipsResponse>>
  function list(
    input?: ListRelationshipsInput,
    options?: RequestOptions
  ): Promise<ListRelationshipsResponse>
  async function list(
    input: ListRelationshipsInput = {},
    options?: RequestOptions
  ): Promise<
    ListRelationshipsResponse | BrewRawResponse<ListRelationshipsResponse>
  > {
    const response = await client.request<ListRelationshipsResponse>({
      method: 'GET',
      path: '/v1/relationships',
      query: {
        relationship: input.relationship,
        fromType: input.fromType,
        fromId: input.fromId,
        toType: input.toType,
        toId: input.toId,
        limit: input.limit,
        cursor: input.cursor,
      },
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function upsert(
    input: UpsertRelationshipInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<UpsertRelationshipResponse>>
  function upsert(
    input: UpsertRelationshipInput,
    options?: RequestOptions
  ): Promise<UpsertRelationshipResponse>
  async function upsert(
    input: UpsertRelationshipInput,
    options?: RequestOptions
  ): Promise<
    UpsertRelationshipResponse | BrewRawResponse<UpsertRelationshipResponse>
  > {
    const response = await client.request<UpsertRelationshipResponse>({
      method: 'POST',
      path: '/v1/relationships',
      body: input,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function deleteRelationship(
    input: DeleteRelationshipInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<DeleteRelationshipResponse>>
  function deleteRelationship(
    input: DeleteRelationshipInput,
    options?: RequestOptions
  ): Promise<DeleteRelationshipResponse>
  async function deleteRelationship(
    input: DeleteRelationshipInput,
    options?: RequestOptions
  ): Promise<
    DeleteRelationshipResponse | BrewRawResponse<DeleteRelationshipResponse>
  > {
    const response = await client.request<DeleteRelationshipResponse>({
      method: 'DELETE',
      path: '/v1/relationships',
      query: {
        relationship: input.relationship,
        fromType: input.fromType,
        fromId: input.fromId,
        toType: input.toType,
        toId: input.toId,
      },
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  return {
    list,
    upsert,
    delete: deleteRelationship,
  }
}

export type RelationshipsResource = ReturnType<
  typeof createRelationshipsResource
>
