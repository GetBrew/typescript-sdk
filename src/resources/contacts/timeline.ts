import type { components, operations } from '../../generated/openapi-types'
import { unwrapResponse, type HttpClient } from '../../core/http'
import type { BrewRawResponse, RequestOptions } from '../../types'

export type GetContactTimelineInput = {
  readonly email: string
} & Readonly<
  NonNullable<operations['getCdpContactTimeline']['parameters']['query']>
>

export type GetContactTimelineResponse =
  components['schemas']['CdpContactTimelineResponse']

export function createGetContactTimeline(client: HttpClient) {
  function timeline(
    input: GetContactTimelineInput,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<GetContactTimelineResponse>>
  function timeline(
    input: GetContactTimelineInput,
    options?: RequestOptions
  ): Promise<GetContactTimelineResponse>
  async function timeline(
    input: GetContactTimelineInput,
    options?: RequestOptions
  ): Promise<
    GetContactTimelineResponse | BrewRawResponse<GetContactTimelineResponse>
  > {
    const response = await client.request<GetContactTimelineResponse>({
      method: 'GET',
      path: `/v1/contacts/${encodeURIComponent(input.email)}/timeline`,
      query: {
        eventKinds: input.eventKinds,
        engagement: input.engagement,
        includeRecencyFor: input.includeRecencyFor,
        from: input.from,
        to: input.to,
        limit: input.limit,
      },
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }
  return timeline
}
