import { SDK_VERSION } from '../version'
import { MAX_BATCH_BYTES } from './limits'
import type { AnalyticsProperties } from './types'

const sensitive =
  /password|passwd|passcode|credential|session.?id|^brew_|^__|innerhtml|outerhtml|^text$|^value$|^html$|^href$|^url$|^referrer$|^current_url$|secret|token|api.?key|authorization|private.?key|credit.?card|card.?number|cookie|^cvv$|^cvc$|^ssn$|^jwt$|^otp$|^iban$|^pan$|email|phone|address|^bearer$|^constructor$|^prototype$|^__proto__$/i
export const isPrivateValue = (text: string) =>
  (text.includes('@') && /[^\s@]+@[^\s@]+\.[^\s@]+/.test(text)) ||
  /^(?:bearer\s|https?:\/\/|eyJ[\w-]+\.|(?:brew|bwh)_[\w-]{24,})/i.test(
    text.trimStart()
  )
const field = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/
export const isEventName = (value: string) =>
  typeof value === 'string' &&
  /^[a-zA-Z][a-zA-Z0-9_. -]{0,199}$/.test(value) &&
  !isPrivateValue(value) &&
  !value.endsWith('.') &&
  !value.includes('..')
function invalid(): never {
  throw new TypeError('Invalid analytics properties')
}
type Budget = { remaining: number }
function clean(value: unknown, depth: number, budget: Budget): unknown {
  budget.remaining -= typeof value === 'string' ? value.length + 2 : 1
  if (budget.remaining < 0) return invalid()
  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.length <= 2048)
    return isPrivateValue(value) ? undefined : value
  if (depth >= 4) return invalid()
  if (Array.isArray(value)) {
    if (value.length > 64) return invalid()
    return value
      .map((entry: unknown) => clean(entry, depth + 1, budget))
      .filter((entry) => entry !== undefined)
  }
  return cleanObject(value, depth, budget)
}

export function properties(value: unknown): AnalyticsProperties {
  return cleanObject(value, 0, { remaining: MAX_BATCH_BYTES })
}
function cleanObject(
  value: unknown,
  depth: number,
  budget: Budget
): AnalyticsProperties {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return invalid()
  const prototype: unknown = Object.getPrototypeOf(value)
  if (prototype !== null && prototype !== Object.prototype) return invalid()
  const keys = Object.keys(value)
  if (keys.length > 64) return invalid()
  const result: Record<string, unknown> = {}
  for (const key of keys) {
    if (sensitive.test(key)) continue
    const entry = (value as Record<string, unknown>)[key]
    if (entry === undefined) continue
    budget.remaining -= key.length + 3
    if (budget.remaining < 0 || !field.test(key)) return invalid()
    const cleaned = clean(entry, depth + 1, budget)
    if (cleaned !== undefined) result[key] = cleaned
  }
  return result
}

export function safePath(path: string): string {
  return (path.split(/[?#]/, 1)[0] ?? '')
    .split('/')
    .slice(0, 12)
    .map((segment) => {
      if (!segment) return ''
      return segment.length <= 40 &&
        /^[a-z]{1,24}(?:-[a-z]{1,24}){0,3}$/.test(segment)
        ? segment
        : ':id'
    })
    .join('/')
}

function referrerHost(): string | undefined {
  if (!document.referrer) return
  try {
    const referrer = new URL(document.referrer)
    if (['http:', 'https:'].includes(referrer.protocol))
      return referrer.hostname
  } catch {
    return undefined
  }
}
const campaignFields = ['utm_source', 'utm_medium', 'utm_campaign']
const contextFields = [
  'language',
  'timezone',
  'device_type',
  'os',
  'browser',
  'sdk_version',
  'device',
  ...campaignFields,
]
export function safeContext(context: AnalyticsProperties): AnalyticsProperties {
  const { path, referrer } = context
  const safe: Record<string, unknown> = {}
  if (typeof path === 'string' && path.startsWith('/'))
    safe.path = safePath(path)
  if (
    typeof referrer === 'string' &&
    /^[a-zA-Z0-9.-]{1,128}$/.test(referrer) &&
    !isPrivateValue(referrer)
  )
    safe.referrer = referrer
  for (const key of contextFields) {
    const value = context[key]
    if (
      typeof value === 'string' &&
      /^[\w. +:/-]{1,128}$/.test(value) &&
      !isPrivateValue(value)
    )
      safe[key] = value
  }
  for (const key of ['viewport_width', 'viewport_height'])
    if (Number.isFinite(context[key])) safe[key] = context[key]
  return safe
}

export function pageContext(): AnalyticsProperties {
  const page: Record<string, unknown> = { path: safePath(location.pathname) }
  const params = new URLSearchParams(location.search)
  for (const key of campaignFields) {
    const value = params.get(key)
    if (
      value &&
      /^[a-zA-Z][a-zA-Z0-9_. -]{0,63}$/.test(value) &&
      !isPrivateValue(value)
    )
      page[key] = value
  }
  return page
}

let timeZone: string | undefined
function browserFamily(agent: string) {
  if (/Edg(?:e|A|iOS)?\//.test(agent)) return 'Edge'
  if (/(?:Opera|OPR)\//.test(agent)) return 'Opera'
  if (/(?:Firefox|FxiOS)\//.test(agent)) return 'Firefox'
  if (/(?:Chrome|CriOS)\//.test(agent)) return 'Chrome'
  return agent.includes('Safari/') ? 'Safari' : 'other'
}
export function browserContext(page = pageContext()): AnalyticsProperties {
  timeZone ??= Intl.DateTimeFormat().resolvedOptions().timeZone
  const agent = navigator.userAgent
  const os =
    agent.match(/(Android|iPhone|iPad|Windows|Mac OS)/)?.[1] ??
    (agent.includes('Linux') ? 'Linux' : 'other')
  return {
    ...page,
    referrer: referrerHost(),
    language: navigator.language,
    timezone: timeZone,
    viewport_width: window.innerWidth,
    viewport_height: window.innerHeight,
    device_type: /Mobile|Android|iPhone/.test(agent) ? 'mobile' : 'desktop',
    os,
    browser: browserFamily(agent),
    sdk_version: SDK_VERSION,
  }
}
