import { BrewInputError } from '../core/errors'
import { capture } from './capture'
import {
  browserContext,
  isEventName,
  isPrivateValue,
  properties,
  safeContext,
} from './privacy'
import { createTransport } from './transport'
import type {
  Analytics,
  AnalyticsError,
  AnalyticsEvent,
  AnalyticsOptions,
  AnalyticsProperties,
} from './types'
export type * from './types'

const ttl = 30 * 60 * 1000
type StorageChange = Pick<StorageEvent, 'key' | 'newValue'>
const localListeners = new Set<(event: StorageChange) => void>()

function randomId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 15) | 64
  bytes[8] = (bytes[8]! & 63) | 128
  const hex = Array.from(bytes, (value) =>
    value.toString(16).padStart(2, '0')
  ).join('')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-')
}

type Session = {
  anonymousId: string
  sessionId: string
  last: number
  sampled: boolean
}
function hasExpired(session: Session, now: number) {
  return now - session.last >= ttl || session.last > now
}
function sessionFromStorage(value: string | null): Session | undefined {
  if (!value) return
  const data: unknown = JSON.parse(value)
  const validId = (id: unknown): id is string =>
    typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)
  if (
    data &&
    typeof data === 'object' &&
    'anonymousId' in data &&
    validId(data.anonymousId) &&
    'sessionId' in data &&
    validId(data.sessionId) &&
    'last' in data &&
    typeof data.last === 'number' &&
    'sampled' in data &&
    typeof data.sampled === 'boolean'
  )
    return {
      anonymousId: data.anonymousId,
      sessionId: data.sessionId,
      last: data.last,
      sampled: data.sampled,
    }
}

export function createAnalytics<
  Events extends object = Record<string, AnalyticsProperties>,
>(options: AnalyticsOptions): Analytics<Events> {
  const { clientId, brandId, autocapture = true, sampleRate = 1 } = options
  if (!/^brew_client_[0-9a-f]{32}$/.test(clientId) || 'apiKey' in options) {
    throw new BrewInputError({
      param: 'clientId',
      message: 'Configure analytics with your publishable Brew client ID.',
    })
  }
  if (brandId !== undefined && !/^[a-zA-Z0-9_-]{1,128}$/.test(brandId)) {
    throw new BrewInputError({
      param: 'brandId',
      message: 'Use a valid brand ID.',
    })
  }
  if (!Number.isFinite(sampleRate) || sampleRate < 0 || sampleRate > 1) {
    throw new BrewInputError({
      param: 'sampleRate',
      message: 'Use a sample rate between 0 and 1.',
    })
  }
  const settings = autocapture === true ? {} : autocapture
  const key = 'brew.analytics.' + clientId + '.' + (brandId ?? '')
  const isBrowser =
    typeof window !== 'undefined' && typeof document !== 'undefined'
  let canPersist = options.persistence !== 'memory'
  let isClosed = false
  let observer: ReturnType<typeof capture> | undefined
  let session: Session | undefined
  let accountId: string | undefined
  let identifyAs:
    | { userId: string; identityToken?: string; expiresAt: number }
    | undefined
  let shared: AnalyticsProperties = {}
  let transport: ReturnType<typeof createTransport> | undefined

  function report(error: AnalyticsError) {
    try {
      options.onError?.(error)
    } catch {
      return
    }
  }
  function storage<T>(action: (storage: Storage) => T, shouldClear = false) {
    if (
      !isBrowser ||
      options.persistence === 'memory' ||
      (!canPersist && !shouldClear)
    )
      return
    try {
      return action(window.localStorage)
    } catch {
      canPersist = false
      report({ code: 'STORAGE_UNAVAILABLE' })
    }
  }
  function persist(next: Session) {
    if (options.persistence === 'memory') return
    const newValue = JSON.stringify(next)
    storage((store) => store.setItem(key, newValue))
    for (const listener of localListeners)
      if (listener !== syncConsent) listener({ key, newValue })
  }
  function startSession(now: number) {
    const anonymousId = session?.anonymousId ?? randomId()
    session = {
      anonymousId,
      sessionId: randomId(),
      last: now,
      sampled: Math.random() < sampleRate,
    }
    observer?.resetPageTiming()
    persist(session)
    if (settings && settings.sessions !== false) emit('product.session_started')
  }
  function current() {
    if (!session || isClosed) return
    const now = Date.now()
    if (hasExpired(session, now)) {
      identifyAs = undefined
      startSession(now)
    }
    return session
  }
  function emit(
    event: string,
    props?: unknown,
    page?: AnalyticsProperties,
    traits?: AnalyticsProperties
  ) {
    if (
      page &&
      event === 'product.page_left' &&
      session &&
      hasExpired(session, Date.now())
    )
      return
    const state = current()
    if (!state) return
    const now = Date.now()
    if (identifyAs && now >= identifyAs.expiresAt) identifyAs = undefined
    if (now - state.last > 10000) {
      state.last = now
      persist(state)
    }
    if (!state.sampled || sampleRate === 0) return
    try {
      if (!isEventName(event)) throw new TypeError()
      const row: AnalyticsEvent = {
        event,
        eventId: randomId(),
        occurredAt: new Date(now).toISOString(),
        anonymousId: state.anonymousId,
        sessionId: state.sessionId,
        ...(identifyAs ? { userId: identifyAs.userId } : {}),
        ...(identifyAs?.identityToken
          ? { identityToken: identifyAs.identityToken }
          : {}),
        ...(traits ? { traits: properties(traits) } : {}),
        properties: { ...shared, ...properties(props ?? {}) },
        context: browserContext(page),
      }
      const sent = options.beforeSend ? options.beforeSend(row) : row
      if (sent === null) return
      if (!isEventName(sent.event)) throw new TypeError()
      transport?.enqueue({
        eventId: row.eventId,
        occurredAt: row.occurredAt,
        anonymousId: row.anonymousId,
        sessionId: row.sessionId,
        ...(sent.userId && row.userId ? { userId: row.userId } : {}),
        ...(sent.userId && sent.identityToken && row.identityToken
          ? { identityToken: row.identityToken }
          : {}),
        event: sent.event,
        properties: properties(sent.properties ?? {}),
        context: safeContext(sent.context),
        ...(sent.traits ? { traits: properties(sent.traits) } : {}),
      })
    } catch {
      report({ code: 'INVALID_EVENT' })
    }
  }
  function start() {
    if (!isBrowser || isClosed || transport || sampleRate === 0) return
    transport = createTransport(clientId, brandId, report)
    session = storage((store) => sessionFromStorage(store.getItem(key)))
    if (!session) startSession(Date.now())
    else current()
    if (options.persistence !== 'memory') {
      window.addEventListener('storage', syncConsent)
      localListeners.add(syncConsent)
    }
    observer = capture(settings, emit, () => {
      void transport?.flush(true)
    })
  }
  function syncConsent(event: StorageChange) {
    if (
      event.key === null ||
      (event.key === key + '.out' && event.newValue === '1')
    )
      return revoke()
    if (event.key !== key) return
    try {
      const next = sessionFromStorage(event.newValue)
      if (!next) return revoke()
      if (next.anonymousId !== session?.anonymousId) accountId = undefined
      if (
        next.anonymousId !== session?.anonymousId ||
        next.sessionId !== session.sessionId
      ) {
        observer?.resetPageTiming()
        identifyAs = undefined
        shared = {}
      }
      session = next
    } catch {
      revoke()
      report({ code: 'STORAGE_UNAVAILABLE' })
    }
  }
  function reset() {
    if (!session || isClosed) return
    session = undefined
    accountId = undefined
    identifyAs = undefined
    shared = {}
    startSession(Date.now())
  }
  function revoke() {
    clear()
    transport?.clear()
    transport = undefined
  }
  function clear() {
    localListeners.delete(syncConsent)
    if (isBrowser) window.removeEventListener('storage', syncConsent)
    observer?.dispose()
    observer = undefined
    session = undefined
    accountId = undefined
    identifyAs = undefined
    shared = {}
  }
  if (
    !options.requireConsent &&
    !storage((store) => store.getItem(key + '.out'))
  )
    start()
  return {
    track: (event, ...args) => emit(event, args[0]),
    register(props) {
      if (!current()) return
      try {
        shared = properties({ ...shared, ...properties(props) })
      } catch {
        report({ code: 'INVALID_EVENT' })
      }
    },
    identify(userId, traits, identityToken) {
      if (!current()) return
      if (
        typeof userId !== 'string' ||
        !userId.trim() ||
        userId.length > 200 ||
        isPrivateValue(userId) ||
        (identityToken !== undefined &&
          (typeof identityToken !== 'string' || identityToken.length > 1024))
      ) {
        if (accountId) reset()
        report({ code: 'INVALID_EVENT' })
        return
      }
      if (!accountId) observer?.resetPageTiming()
      else if (accountId !== userId) {
        reset()
        if (identityToken) {
          report({ code: 'INVALID_EVENT' })
          return
        }
      }
      accountId = userId
      identifyAs = {
        userId,
        ...(identityToken ? { identityToken } : {}),
        expiresAt: Date.now() + ttl,
      }
      emit('product.identified', undefined, undefined, traits)
    },
    getAnonymousId: () => current()?.anonymousId ?? null,
    getSessionId: () => current()?.sessionId ?? null,
    reset,
    optIn() {
      if (isClosed) return
      storage((store) => store.removeItem(key + '.out'))
      start()
    },
    optOut() {
      if (isClosed) return
      revoke()
      if (options.persistence !== 'memory')
        for (const listener of localListeners) listener({ key, newValue: null })
      storage((store) => {
        store.removeItem(key)
        store.setItem(key + '.out', '1')
      }, true)
    },
    flush: () => transport?.flush() ?? Promise.resolve(),
    shutdown() {
      isClosed = true
      clear()
      return transport?.shutdown() ?? Promise.resolve()
    },
  }
}
