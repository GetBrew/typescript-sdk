import { type HttpClient, unwrapResponse } from '../../core/http'
import type { components } from '../../generated/openapi-types'
import type { BrewRawResponse, RequestOptions } from '../../types'

type SendRequest = components['schemas']['SendEmailRequest']
type CampaignRequest = Exclude<SendRequest, { test: true }>

type CampaignDelivery =
  | { domainId: string; delivery?: never; stopAt?: never }
  | {
      delivery: NonNullable<CampaignRequest['delivery']>
      domainId?: never
      from?: never
      gradualSend?: never
      smartSend?: false
    }

type DefaultSendPayload = {
  [key: string]: components['schemas']['SendPayloadValue']
}

export type SendEmailInput<
  TPayload extends Record<string, unknown> = DefaultSendPayload,
> =
  | (Omit<Extract<SendRequest, { test: true }>, 'payload'> & {
      payload?: TPayload
      delivery?: never
      stopAt?: never
    })
  | (CampaignRequest & CampaignDelivery)

export type SendEmailTestResponse =
  components['schemas']['SendEmailTestResponse']

export type SendEmailCampaignResponse =
  components['schemas']['SendsPostResponse']

export type SendEmailResponse =
  | SendEmailTestResponse
  | SendEmailCampaignResponse

export type SendEmailStatus = SendEmailResponse['status']

export function createSendEmail(client: HttpClient) {
  function sendEmail<
    TPayload extends Record<string, unknown> = DefaultSendPayload,
  >(
    input: SendEmailInput<TPayload>,
    options: RequestOptions & { readonly raw: true }
  ): Promise<BrewRawResponse<SendEmailResponse>>
  function sendEmail<
    TPayload extends Record<string, unknown> = DefaultSendPayload,
  >(
    input: SendEmailInput<TPayload>,
    options?: RequestOptions
  ): Promise<SendEmailResponse>
  async function sendEmail(
    input: SendEmailInput,
    options?: RequestOptions
  ): Promise<SendEmailResponse | BrewRawResponse<SendEmailResponse>> {
    const response = await client.request<SendEmailResponse>({
      method: 'POST',
      path: '/v1/sends',
      body: input,
      ...(options ? { options } : {}),
    })
    return unwrapResponse(response, options)
  }
  return sendEmail
}
