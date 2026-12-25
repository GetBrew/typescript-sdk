import type { components } from '../../generated/openapi-types'
import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

export type MergeContactsInput =
  components['schemas']['CdpContactsMergeRequest']

export type MergeContactsResponse =
  components['schemas']['CdpContactsMergeResponse']

export function createMergeContacts(client: HttpClient) {
  function merge(
    input: MergeContactsInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<MergeContactsResponse>>
  function merge(
    input: MergeContactsInput,
    options?: RequestOptions
  ): Promise<MergeContactsResponse>
  async function merge(
    input: MergeContactsInput,
    options?: RequestOptions
  ): Promise<MergeContactsResponse | BrewRawResponse<MergeContactsResponse>> {
    const response = await client.request<MergeContactsResponse>({
      method: 'POST',
      path: '/v1/contacts/merge',
      body: input,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }
  return merge
}
