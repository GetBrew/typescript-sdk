import type { components, operations } from '../../generated/openapi-types'
import type { HttpClient } from '../../core/http'
import { serializeInclude } from '../../core/url'
import { webhookMethod } from '../webhooks/method'

type Schemas = components['schemas']
type QueryOf<Operation extends keyof operations> = Readonly<
  NonNullable<operations[Operation]['parameters']['query']>
>
type RunInput = { readonly runId: string }

export const WEBSITE_TRACKING_INCLUDE_TOKENS = [
  'artifacts',
  'timeline',
  'insights',
  'opportunities',
  'emails',
] as const
export type WebsiteTrackingIncludeToken =
  (typeof WEBSITE_TRACKING_INCLUDE_TOKENS)[number]

export type CreateWebsiteTrackingRunInput = Readonly<
  Schemas['WebsiteTrackingCreateRunRequest']
>
export type CreateWebsiteTrackingRunResponse =
  Schemas['WebsiteTrackingCreateRunResponse']
export type ListWebsiteTrackingRunsInput = QueryOf<'listWebsiteTrackingRuns'>
export type ListWebsiteTrackingRunsResponse =
  Schemas['WebsiteTrackingRunListResponse']
export type GetWebsiteTrackingRunInput = RunInput & {
  readonly include?: ReadonlyArray<WebsiteTrackingIncludeToken> | string
}
export type GetWebsiteTrackingRunResponse = Schemas['WebsiteTrackingRunDetail']
export type ListWebsiteTrackingArtifactsInput = RunInput &
  QueryOf<'listWebsiteTrackingArtifacts'>
export type ListWebsiteTrackingArtifactsResponse =
  Schemas['WebsiteTrackingArtifactListResponse']
export type GetWebsiteTrackingInsightsInput = RunInput &
  QueryOf<'getWebsiteTrackingInsights'>
export type GetWebsiteTrackingInsightsResponse =
  Schemas['WebsiteTrackingInsightsBundle']
export type ListWebsiteTrackingEmailsInput = RunInput &
  QueryOf<'listWebsiteTrackingEmails'>
export type ListWebsiteTrackingEmailsResponse =
  Schemas['WebsiteTrackingEmailListResponse']
export type WebsiteTrackingRunActionInput = RunInput
export type SetWebsiteTrackingCollectionInput = RunInput &
  Readonly<Schemas['WebsiteTrackingRunCollectionRequest']>
export type WebsiteTrackingActionResponse =
  Schemas['WebsiteTrackingActionResult']

export function createWebsiteTrackingResource(client: HttpClient) {
  return {
    createRun: webhookMethod<
      CreateWebsiteTrackingRunInput,
      CreateWebsiteTrackingRunResponse
    >(client, (input) => ({
      method: 'POST',
      path: '/v1/website-tracking/runs',
      body: input,
    })),
    listRuns: webhookMethod<
      ListWebsiteTrackingRunsInput,
      ListWebsiteTrackingRunsResponse
    >(client, (input) => ({
      method: 'GET',
      path: '/v1/website-tracking/runs',
      query: {
        preset: input.preset,
        outcome: input.outcome,
        collectionState: input.collectionState,
        domain: input.domain,
        limit: input.limit,
        cursor: input.cursor,
      },
    })),
    getRun: webhookMethod<
      GetWebsiteTrackingRunInput,
      GetWebsiteTrackingRunResponse
    >(client, (input) => ({
      method: 'GET',
      path: `/v1/website-tracking/runs/${encodeURIComponent(input.runId)}`,
      query: { include: serializeInclude({ include: input.include }) },
    })),
    listArtifacts: webhookMethod<
      ListWebsiteTrackingArtifactsInput,
      ListWebsiteTrackingArtifactsResponse
    >(client, (input) => ({
      method: 'GET',
      path: `/v1/website-tracking/runs/${encodeURIComponent(input.runId)}/artifacts`,
      query: {
        stage: input.stage,
        kind: input.kind,
        limit: input.limit,
        cursor: input.cursor,
      },
    })),
    getInsights: webhookMethod<
      GetWebsiteTrackingInsightsInput,
      GetWebsiteTrackingInsightsResponse
    >(client, (input) => ({
      method: 'GET',
      path: `/v1/website-tracking/runs/${encodeURIComponent(input.runId)}/insights`,
      query: { version: input.version },
    })),
    listEmails: webhookMethod<
      ListWebsiteTrackingEmailsInput,
      ListWebsiteTrackingEmailsResponse
    >(client, (input) => ({
      method: 'GET',
      path: `/v1/website-tracking/runs/${encodeURIComponent(input.runId)}/emails`,
      query: { stage: input.stage, limit: input.limit, cursor: input.cursor },
    })),
    retryRun: webhookMethod<
      WebsiteTrackingRunActionInput,
      WebsiteTrackingActionResponse
    >(client, (input) => ({
      method: 'POST',
      path: `/v1/website-tracking/runs/${encodeURIComponent(input.runId)}/retry`,
    })),
    cancelRun: webhookMethod<
      WebsiteTrackingRunActionInput,
      WebsiteTrackingActionResponse
    >(client, (input) => ({
      method: 'POST',
      path: `/v1/website-tracking/runs/${encodeURIComponent(input.runId)}/cancel`,
    })),
    setCollection: webhookMethod<
      SetWebsiteTrackingCollectionInput,
      WebsiteTrackingActionResponse
    >(client, (input) => ({
      method: 'POST',
      path: `/v1/website-tracking/runs/${encodeURIComponent(input.runId)}/collection`,
      body: { collectionState: input.collectionState },
    })),
    refreshInsights: webhookMethod<
      WebsiteTrackingRunActionInput,
      WebsiteTrackingActionResponse
    >(client, (input) => ({
      method: 'POST',
      path: `/v1/website-tracking/runs/${encodeURIComponent(input.runId)}/insights/refresh`,
    })),
  }
}

export type WebsiteTrackingResource = ReturnType<
  typeof createWebsiteTrackingResource
>
