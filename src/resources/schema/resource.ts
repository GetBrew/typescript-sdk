import type { components, operations } from '../../generated/openapi-types'
import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

export type GetSchemaResponse = components['schemas']['CdpSchemaResponse']
export type PatchSchemaInput = components['schemas']['CdpSchemaPatchRequest']
export type PatchSchemaResponse =
  operations['patchCdpSchema']['responses'][200]['content']['application/json']

export function createSchemaResource(client: HttpClient) {
  function get(
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<GetSchemaResponse>>
  function get(options?: RequestOptions): Promise<GetSchemaResponse>
  async function get(
    options?: RequestOptions
  ): Promise<GetSchemaResponse | BrewRawResponse<GetSchemaResponse>> {
    const response = await client.request<GetSchemaResponse>({
      method: 'GET',
      path: '/v1/schema',
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  function patch(
    input: PatchSchemaInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<PatchSchemaResponse>>
  function patch(
    input: PatchSchemaInput,
    options?: RequestOptions
  ): Promise<PatchSchemaResponse>
  async function patch(
    input: PatchSchemaInput,
    options?: RequestOptions
  ): Promise<PatchSchemaResponse | BrewRawResponse<PatchSchemaResponse>> {
    const response = await client.request<PatchSchemaResponse>({
      method: 'PATCH',
      path: '/v1/schema',
      body: input,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }

  return {
    get,
    patch,
  }
}

export type SchemaResource = ReturnType<typeof createSchemaResource>
