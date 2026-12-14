export type AnalyticsProperties = Readonly<Record<string, unknown>>
export type AnalyticsEvent = Readonly<{
  event: string
  eventId: string
  occurredAt: string
  anonymousId: string
  sessionId: string
  userId?: string
  identityToken?: string
  traits?: AnalyticsProperties
  properties?: AnalyticsProperties
  context: AnalyticsProperties
}>
export type AnalyticsError = Readonly<{
  code:
    | 'INVALID_EVENT'
    | 'QUEUE_FULL'
    | 'OFFLINE_EXPIRED'
    | 'TRANSPORT'
    | 'REJECTED'
    | 'STORAGE_UNAVAILABLE'
  status?: number
  rejected?: number
}>
export type AutocaptureOptions = Readonly<{
  sessions?: boolean
  pageViews?: boolean
  pageLeaves?: boolean
  clicks?: boolean
  forms?: boolean
  links?: boolean
  downloads?: boolean
}>
export type AnalyticsOptions = Readonly<{
  clientId: string
  brandId?: string
  requireConsent?: boolean
  persistence?: 'local' | 'memory'
  sampleRate?: number
  autocapture?: boolean | AutocaptureOptions
  beforeSend?: (event: AnalyticsEvent) => AnalyticsEvent | null
  onError?: (error: AnalyticsError) => void
}>
export type Analytics<
  Events extends object = Record<string, AnalyticsProperties>,
> = Readonly<{
  track: <Name extends keyof Events & string>(
    event: Name,
    ...args: Record<never, never> extends Events[Name]
      ? [properties?: Events[Name]]
      : [properties: Events[Name]]
  ) => void
  register: (properties: AnalyticsProperties) => void
  identify: (
    userId: string,
    traits?: AnalyticsProperties,
    identityToken?: string
  ) => void
  getAnonymousId: () => string | null
  getSessionId: () => string | null
  reset: () => void
  optOut: () => void
  optIn: () => void
  flush: () => Promise<void>
  shutdown: () => Promise<void>
}>
