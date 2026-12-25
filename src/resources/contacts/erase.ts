import type { components } from '../../generated/openapi-types'
import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

export type EraseContactInput = {
  readonly email: string
}

export type EraseContactResponse =
  components['schemas']['CdpContactEraseResponse']

export function createEraseContact(client: HttpClient) {
  function erase(
    input: EraseContactInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<EraseContactResponse>>
  function erase(
    input: EraseContactInput,
    options?: RequestOptions
  ): Promise<EraseContactResponse>
  async function erase(
    input: EraseContactInput,
    options?: RequestOptions
  ): Promise<EraseContactResponse | BrewRawResponse<EraseContactResponse>> {
    const response = await client.request<EraseContactResponse>({
      method: 'POST',
      path: `/v1/contacts/${encodeURIComponent(input.email)}/erase`,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }
  return erase
}
