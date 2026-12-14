// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAnalytics, type AnalyticsEvent } from '../src/analytics'

const clientId = 'brew_client_0123456789abcdef0123456789abcdef'
const fetcher = vi.fn<typeof fetch>()
const clients: Array<{ shutdown: () => Promise<void> }> = []
function events() {
  return fetcher.mock.calls.flatMap(([, init]) => {
    if (typeof init?.body !== 'string') throw new TypeError('Expected JSON')
    return (JSON.parse(init.body) as { events: Array<AnalyticsEvent> }).events
  })
}
function click(selector: string) {
  const target = document.querySelector(selector)!
  target.addEventListener('click', (e) => e.preventDefault(), { once: true })
  target.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true })
  )
}
beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  history.replaceState(
    {},
    '',
    '/orders/12345?secret=raw_secret&utm_source=search#private'
  )
  vi.stubGlobal('fetch', fetcher)
  fetcher.mockImplementation(() =>
    Promise.resolve(Response.json({ rejected: 0 }))
  )
})
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.shutdown()))
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('browser product analytics', () => {
  it('collects once for SPA navigation and sanitizes automatic events and metadata', async () => {
    document.body.innerHTML = `<button class="raw_text" id="private">raw_text</button>
    <a href="/docs/export.pdf?raw_secret">raw_text</a>
    <a href="https://example.com/?raw_secret" id="link">raw_text</a>
    <div data-brew-ignore><button id="ignored">raw_text</button></div>
    <button data-brew-event="signup_started"><span>raw_text</span></button>
    <div contenteditable="true"><button class="editor">raw_text</button></div>
    <form action="/private"><input value="raw_secret"></form>`
    const analytics = createAnalytics({ clientId, brandId: 'brand_a' })
    clients.push(analytics)
    history.pushState({}, '', '/projects/ada%40example.com?raw_secret')
    history.replaceState({}, '', '/projects/ada%40example.com?modal=private')
    for (const selector of [
      'button',
      'a',
      '#link',
      '#ignored',
      'span',
      '.editor',
      'input',
    ])
      click(selector)
    document
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0]!
    expect(url).toBe(
      'https://brew.new/api/collect/v1/events?clientId=' + clientId
    )
    expect(init).toMatchObject({
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    expect(init?.body).toContain('"brandId":"brand_a"')
    expect(
      JSON.stringify(events().map((row) => [row.context, row.properties]))
    ).not.toMatch(/raw_secret|raw_text|private|ada%40|12345|authorization/i)
    expect(events().map((row) => row.event)).toEqual([
      'product.session_started',
      'product.page_viewed',
      'product.page_left',
      'product.page_viewed',
      'product.element_clicked',
      'product.file_downloaded',
      'product.link_clicked',
      'signup_started',
      'product.form_submitted',
    ])
    expect(events()[1]?.context).toMatchObject({ utm_source: 'search' })
    expect(new Set(events().map((row) => row.eventId)).size).toBe(
      events().length
    )
  })

  it('supports typed custom events, registration, explicit identification and reset', async () => {
    type Events = { project_created: { seats: number } }
    const analytics = createAnalytics<Events>({
      clientId,
      autocapture: false,
      beforeSend: (row) => (row.properties?.seats === 0 ? null : row),
    })
    clients.push(analytics)
    analytics.register({ tier: 'pro', token: 'raw_secret' })
    const original = analytics.getAnonymousId()
    const session = analytics.getSessionId()
    analytics.identify('user_1', { plan: 'pro' }, 'signed_proof')
    analytics.track('project_created', { seats: 0 })
    analytics.track('project_created', { seats: 3 })
    analytics.reset()
    analytics.track('project_created', { seats: 4 })
    expect(analytics.getAnonymousId()).not.toBe(original)
    expect(analytics.getSessionId()).not.toBe(session)
    await analytics.flush()
    const rows = events()
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({
      event: 'product.identified',
      userId: 'user_1',
      traits: { plan: 'pro' },
      identityToken: 'signed_proof',
    })
    expect(rows[1]).toMatchObject({
      event: 'project_created',
      userId: 'user_1',
      properties: { tier: 'pro', seats: 3 },
      anonymousId: original,
      sessionId: session,
    })
    expect(rows[2]).not.toHaveProperty('userId')
    expect(rows[2]?.properties).toEqual({ seats: 4 })
    expect(JSON.stringify(rows)).not.toContain('raw_secret')
    expect(JSON.stringify(localStorage)).not.toMatch(/signed_proof|user_1|pro/)
  })

  it('collects nothing before consent and clears pending events and identifiers on revocation', async () => {
    const analytics = createAnalytics({ clientId, requireConsent: true })
    clients.push(analytics)
    analytics.track('discarded')
    expect(analytics.getAnonymousId()).toBeNull()
    expect(localStorage.length).toBe(0)
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetcher).not.toHaveBeenCalled()
    analytics.optIn()
    const original = analytics.getAnonymousId()
    analytics.track('revoked')
    analytics.optOut()
    analytics.track('discarded')
    await analytics.flush()
    expect(fetcher).not.toHaveBeenCalled()
    expect(JSON.stringify(localStorage)).not.toContain(original)
    analytics.optIn()
    expect(analytics.getAnonymousId()).not.toBe(original)
    await analytics.flush()
    expect(events().map((row) => row.event)).toEqual([
      'product.session_started',
      'product.page_viewed',
    ])
  })

  it('persists opt-out and honors the no-storage option', async () => {
    const original = createAnalytics({ clientId })
    original.optOut()
    await original.shutdown()
    const reopened = createAnalytics({ clientId })
    clients.push(reopened)
    await reopened.flush()
    expect(fetcher).not.toHaveBeenCalled()
    reopened.optIn()
    await reopened.shutdown()
    localStorage.clear()
    const inMemory = createAnalytics({ clientId, persistence: 'memory' })
    clients.push(inMemory)
    expect(inMemory.getSessionId()).toBeTruthy()
    expect(localStorage.length).toBe(0)
  })

  it('rotates idle sessions, bounds batches, and keeps event IDs on a retry', async () => {
    const analytics = createAnalytics({ clientId, autocapture: false })
    clients.push(analytics)
    const session = analytics.getSessionId()
    vi.setSystemTime(Date.now() + 31 * 60_000)
    fetcher.mockImplementationOnce(() =>
      Promise.resolve(
        new Response('', { status: 429, headers: { 'retry-after': '1' } })
      )
    )
    for (let i = 0; i < 21; i++) analytics.track('purchase', { index: i })
    await vi.advanceTimersByTimeAsync(999)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(events()).toHaveLength(20)
    expect(events()[0]?.sessionId).not.toBe(session)
    await vi.advanceTimersByTimeAsync(5000)
    await analytics.flush()
    expect(fetcher.mock.calls[0]?.[1]?.body).toBe(
      fetcher.mock.calls[1]?.[1]?.body
    )
    expect(new Set(events().map((row) => row.eventId)).size).toBe(21)
  })

  it('drops invalid and oversized payloads and reports partial rejection without replaying successes', async () => {
    const onError = vi.fn()
    const analytics = createAnalytics({ clientId, autocapture: false, onError })
    clients.push(analytics)
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    analytics.track('cycle', cyclic)
    analytics.track('oversize', { payload: 'x'.repeat(35000) })
    analytics.track('ok', { nested: { api_key: 'raw_secret', safe: false } })
    fetcher.mockImplementationOnce(() =>
      Promise.resolve(
        Response.json({
          rejected: 1,
          results: [{ index: 0, status: 'rejected', code: 'DENIED' }],
        })
      )
    )
    await analytics.flush()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(events()).toHaveLength(1)
    expect(JSON.stringify(events())).not.toContain('raw_secret')
    expect(onError).toHaveBeenCalledTimes(3)
  })
  it('flushes on pagehide and removes instrumentation at shutdown', async () => {
    const push = Object.getOwnPropertyDescriptor(history, 'pushState')
    const analytics = createAnalytics({ clientId })
    window.dispatchEvent(new Event('pagehide'))
    await analytics.shutdown()
    expect(fetcher.mock.calls[0]?.[1]?.keepalive).toBe(true)
    expect(events().at(-1)?.event).toBe('product.page_left')
    expect(Object.getOwnPropertyDescriptor(history, 'pushState')).toEqual(push)
    history.pushState({}, '', '/other')
    analytics.track('ignored')
    await analytics.flush()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('removes private custom data before network, including string values, and honors trait removal in beforeSend', async () => {
    const analytics = createAnalytics({
      clientId,
      autocapture: false,
      beforeSend: (row) => {
        const { traits, ...clean } = row
        return traits ? clean : row
      },
    })
    clients.push(analytics)
    analytics.identify('usr', { plan: 'trial' })
    analytics.track('Started trial', {
      name: 'ada@example.com',
      address: 'hidden',
      data: ['https://test.invalid?token=abc', 'ok'],
      text: 'hidden',
      title: 'Public',
      brew_verified: true,
    })
    await analytics.flush()
    expect(events()[0]).not.toHaveProperty('traits')
    expect(events()[1]?.properties).toEqual({ title: 'Public', data: ['ok'] })
  })

  it('isolates anonymous IDs by brand, coordinates opt-out across tabs and stays idle with no sampling', async () => {
    const trackers = ['a', 'b'].map((brandId) =>
      createAnalytics({ clientId, brandId })
    )
    clients.push(...trackers)
    expect(trackers[0]!.getAnonymousId()).not.toBe(
      trackers[1]!.getAnonymousId()
    )
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'brew.analytics.' + clientId + '.a.out',
        newValue: '1',
      })
    )
    await trackers[0]!.flush()
    expect(trackers[0]!.getAnonymousId()).toBeNull()
    expect(trackers[1]!.getAnonymousId()).toBeTruthy()
    const quiet = createAnalytics({ clientId, brandId: 'b', sampleRate: 0 })
    clients.push(quiet)
    await quiet.flush()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('never lets an individual encoded batch exceed the limit and reports permanent errors once', async () => {
    const onError = vi.fn()
    const tracker = createAnalytics({ clientId, autocapture: false, onError })
    clients.push(tracker)
    fetcher.mockImplementation(() =>
      Promise.resolve(new Response(null, { status: 403 }))
    )
    for (let i = 0; i < 12; i++)
      tracker.track('large', { size: '界'.repeat(2000) })
    await tracker.flush()
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(onError).toHaveBeenCalledTimes(3)
    for (const [, init] of fetcher.mock.calls) {
      expect(
        new TextEncoder().encode(
          typeof init?.body === 'string' ? init.body : ''
        ).length
      ).toBeLessThanOrEqual(32768)
    }
  })
})

it('boots an async script from its dataset once, with consent held until explicitly granted', async () => {
  const script = document.createElement('script')
  script.dataset.clientId = clientId
  script.dataset.brandId = 'brand_b'
  script.dataset.requireConsent = 'true'
  vi.spyOn(document, 'currentScript', 'get').mockReturnValue(script)
  await import('../src/analytics/script')
  const analytics = window.brewAnalytics!
  clients.push(analytics)
  expect(analytics.getAnonymousId()).toBeNull()
  analytics.optIn()
  await analytics.flush()
  expect(fetcher.mock.calls[0]?.[1]?.body).toContain('"brandId":"brand_b"')
  delete window.brewAnalytics
})

it('clears verified identity when a different tab rotates IDs on logout', async () => {
  const tracker = createAnalytics({ clientId, autocapture: false })
  clients.push(tracker)
  tracker.identify('usr_12', { plan: 'trial' }, 'signed_proof')
  const anonymousId = crypto.randomUUID()
  const sessionId = crypto.randomUUID()
  const newValue = JSON.stringify({
    anonymousId,
    sessionId,
    last: Date.now(),
    sampled: true,
  })
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: 'brew.analytics.' + clientId + '.',
      newValue,
    })
  )
  tracker.track('post_logout')
  await tracker.flush()
  expect(events().at(-1)).toMatchObject({ anonymousId, sessionId })
  expect(events().at(-1)).not.toHaveProperty('userId')
  expect(events().at(-1)).not.toHaveProperty('identityToken')
})

it('handles unavailable storage and bounds private values after a beforeSend edit', async () => {
  const onError = vi.fn()
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Unavailable')
  })
  const tracker = createAnalytics({
    clientId,
    autocapture: false,
    onError,
    beforeSend: (row) => ({
      ...row,
      context: {
        ...row.context,
        path: '/safe?token=hidden#session',
        referrer: 'https://private.invalid',
      },
      properties: { ...row.properties, nested: { passcode: 'hidden' } },
    }),
  })
  clients.push(tracker)
  tracker.track('checkout')
  await tracker.flush()
  expect(events()).toHaveLength(1)
  expect(events()[0]?.context.path).toBe('/safe')
  expect(JSON.stringify(events())).not.toMatch(/hidden|private.invalid/)
  expect(onError).toHaveBeenCalledWith({ code: 'STORAGE_UNAVAILABLE' })
})

it('never attributes a subsequent action to a previous user after an invalid identify', async () => {
  const tracker = createAnalytics({ clientId, autocapture: false })
  clients.push(tracker)
  tracker.identify('usr_12', { plan: 'trial' }, 'signed_proof')
  tracker.identify('invalid@example.com')
  tracker.track('checkout')
  await tracker.flush()
  expect(events().at(-1)).not.toHaveProperty('identityToken')
})

it('holds a bounded in-memory queue while offline and resumes on reconnect', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const onError = vi.fn()
  const tracker = createAnalytics({ clientId, autocapture: false, onError })
  clients.push(tracker)
  for (let i = 0; i < 201; i++) tracker.track('offline_test', { index: i })
  await vi.advanceTimersByTimeAsync(60_000)
  await tracker.flush()
  expect(fetcher).not.toHaveBeenCalled()
  expect(onError).toHaveBeenCalledWith({ code: 'QUEUE_FULL' })
  expect(JSON.stringify(localStorage)).not.toContain('offline_test')
  online.mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  await vi.advanceTimersByTimeAsync(1)
  expect(fetcher).toHaveBeenCalledTimes(10)
  expect(events().map((row) => row.properties?.index)).toEqual(
    Array.from({ length: 200 }, (_, i) => i)
  )
})

it('expires offline data after five minutes and discards pending work on opt-out', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const onError = vi.fn()
  const tracker = createAnalytics({ clientId, autocapture: false, onError })
  clients.push(tracker)
  tracker.track('expired')
  await vi.advanceTimersByTimeAsync(5 * 60_000 + 1)
  expect(onError).toHaveBeenCalledWith({ code: 'OFFLINE_EXPIRED', rejected: 1 })
  tracker.track('revoked')
  tracker.optOut()
  online.mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  await vi.advanceTimersByTimeAsync(5000)
  expect(fetcher).not.toHaveBeenCalled()
})

it('retries the same occurrence on reconnect after going offline mid-request', async () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const tracker = createAnalytics({ clientId, autocapture: false })
  clients.push(tracker)
  fetcher.mockImplementationOnce(() => {
    online.mockReturnValue(false)
    return Promise.reject(new TypeError('Offline'))
  })
  tracker.track('retry')
  await tracker.flush()
  online.mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  await vi.advanceTimersByTimeAsync(1)
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(events()[0]?.eventId).toBe(events()[1]?.eventId)
})

it('splits oversized requests and drops only the refused single event', async () => {
  const onError = vi.fn()
  const tracker = createAnalytics({ clientId, autocapture: false, onError })
  clients.push(tracker)
  const ids: Array<Array<string>> = []
  fetcher.mockImplementation((_, init) => {
    if (typeof init?.body !== 'string') throw new TypeError('Missing body')
    const batch = (JSON.parse(init.body) as { events: Array<AnalyticsEvent> })
      .events
    ids.push(batch.map((row) => row.eventId))
    if (batch.some((row) => row.event === 'too_large'))
      return Promise.resolve(new Response(null, { status: 413 }))
    return Promise.resolve(Response.json({ rejected: 0 }))
  })
  for (const name of ['first', 'second', 'too_large', 'fourth'])
    tracker.track(name)
  await tracker.flush()
  const original = ids[0]!
  expect(ids).toEqual([
    original,
    original.slice(0, 2),
    original.slice(2),
    [original[2]],
    [original[3]],
  ])
  expect(onError).toHaveBeenCalledTimes(1)
  expect(onError).toHaveBeenCalledWith(
    expect.objectContaining({ code: 'REJECTED', status: 413 })
  )
})

it('requires consent even for a bare script attribute', async () => {
  vi.resetModules()
  const script = document.createElement('script')
  script.dataset.clientId = clientId
  script.setAttribute('data-require-consent', '')
  vi.spyOn(document, 'currentScript', 'get').mockReturnValue(script)
  await import('../src/analytics/script')
  const tracker = window.brewAnalytics!
  delete window.brewAnalytics
  clients.push(tracker)
  expect(tracker.getSessionId()).toBeNull()
  expect(localStorage.length).toBe(0)
})

it('coordinates revocation and reset within one page for matching local trackers', async () => {
  const first = createAnalytics({ clientId, autocapture: false })
  const second = createAnalytics({ clientId, autocapture: false })
  clients.push(first, second)
  second.identify('user_1', { plan: 'pro' }, 'signed_proof')
  first.reset()
  expect(second.getAnonymousId()).toBe(first.getAnonymousId())
  second.track('after_reset')
  await second.flush()
  expect(events().at(-1)).not.toHaveProperty('identityToken')
  second.track('pending')
  first.optOut()
  expect(second.getSessionId()).toBeNull()
  await second.flush()
  expect(events()).toHaveLength(2)
})

it('still clears identifiers when storage failed to save a session', async () => {
  const tracker = createAnalytics({ clientId })
  clients.push(tracker)
  const original = tracker.getAnonymousId()
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('Quota exceeded', 'QuotaExceededError')
  })
  tracker.reset()
  tracker.optOut()
  await tracker.flush()
  expect(JSON.stringify(localStorage)).not.toContain(original)
  expect(fetcher).not.toHaveBeenCalled()
})

it('prevents a disabled sample from suppressing a later installation', async () => {
  const muted = createAnalytics({ clientId, sampleRate: 0 })
  await muted.shutdown()
  expect(localStorage.length).toBe(0)
  const tracker = createAnalytics({ clientId })
  clients.push(tracker)
  await tracker.flush()
  expect(events()).toHaveLength(2)
})

it('keeps working when the browser only provides getRandomValues', async () => {
  const original = crypto
  vi.stubGlobal('crypto', {
    getRandomValues: original.getRandomValues.bind(original),
  })
  const tracker = createAnalytics({ clientId })
  clients.push(tracker)
  await tracker.flush()
  expect(tracker.getAnonymousId()).toMatch(/^[0-9a-f-]{36}$/)
  expect(new Set(events().map((row) => row.eventId)).size).toBe(2)
})

it('leaves a read-only history implementation intact', async () => {
  const original = Object.getOwnPropertyDescriptor(history, 'replaceState')
  const push = Object.getOwnPropertyDescriptor(history, 'pushState')
  const methods: Record<'replaceState', History['replaceState']> = history
  Object.defineProperty(history, 'replaceState', {
    configurable: true,
    writable: false,
    value: methods.replaceState,
  })
  try {
    const tracker = createAnalytics({ clientId })
    await tracker.shutdown()
    expect(events()[1]?.event).toBe('product.page_viewed')
  } finally {
    if (original) Object.defineProperty(history, 'replaceState', original)
    else Reflect.deleteProperty(history, 'replaceState')
    if (push) Object.defineProperty(history, 'pushState', push)
    else Reflect.deleteProperty(history, 'pushState')
  }
})

it('respects ignored shadow subtrees and captures named forms only on submit', async () => {
  document.body.innerHTML =
    '<div role="button" id="host"></div><form data-brew-event="signup"><label>Name</label></form>'
  const shadow = document.querySelector('#host')!.attachShadow({ mode: 'open' })
  shadow.innerHTML = '<button data-brew-ignore>private</button>'
  const tracker = createAnalytics({ clientId })
  clients.push(tracker)
  shadow.querySelector('button')!.click()
  click('label')
  document
    .querySelector('form')!
    .dispatchEvent(new Event('submit', { bubbles: true }))
  await tracker.flush()
  expect(
    events()
      .slice(2)
      .map((row) => row.event)
  ).toEqual(['signup'])
})

it('associates the departing SPA page with its own campaign', async () => {
  const tracker = createAnalytics({ clientId })
  clients.push(tracker)
  history.pushState({}, '', '/details?utm_source=destination')
  await tracker.flush()
  expect(events()[2]?.context).toMatchObject({
    path: '/orders/:id',
    utm_source: 'search',
  })
  expect(events()[3]?.context).toMatchObject({
    path: '/details',
    utm_source: 'destination',
  })
})

it('drops sensitive names, referrers and padded private strings before transmission', async () => {
  const tracker = createAnalytics({ clientId, autocapture: false })
  clients.push(tracker)
  tracker.track('Bearer private')
  tracker.track('public', {
    referrer: '/private',
    nested: ['   Bearer private', ' https://private.invalid/', 'ok'],
  })
  await tracker.flush()
  expect(events().map((row) => row.event)).toEqual(['public'])
  expect(events()[0]?.properties).toEqual({ nested: ['ok'] })
})

it('avoids creating an extra session when a long idle page closes', async () => {
  const tracker = createAnalytics({ clientId })
  clients.push(tracker)
  await tracker.flush()
  vi.setSystemTime(Date.now() + 31 * 60_000)
  window.dispatchEvent(new Event('pagehide'))
  await tracker.flush()
  expect(events().map((row) => row.event)).toEqual([
    'product.session_started',
    'product.page_viewed',
  ])
})

it('starts a keepalive request for pagehide without awaiting the previous flush', async () => {
  const tracker = createAnalytics({ clientId })
  clients.push(tracker)
  let resume: (() => void) | undefined
  fetcher.mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        resume = () => resolve(Response.json({ rejected: 0 }))
      })
  )
  const sending = tracker.flush()
  tracker.track('outgoing')
  window.dispatchEvent(new Event('pagehide'))
  const isImmediate = fetcher.mock.calls.at(1)?.[1]?.keepalive
  resume?.()
  await sending
  await tracker.flush()
  expect(isImmediate).toBe(true)
  expect(events().map((row) => row.event)).toEqual([
    'product.session_started',
    'product.page_viewed',
    'outgoing',
    'product.page_left',
  ])
})

it('reports browser families over compatibility tokens without sending a raw agent', async () => {
  const agent = vi
    .spyOn(navigator, 'userAgent', 'get')
    .mockReturnValue(
      'Mozilla/5.0 (Windows NT 10.0) Chrome/110.0 Safari/537.36 Edg/110.0'
    )
  const tracker = createAnalytics({ clientId, autocapture: false })
  clients.push(tracker)
  tracker.track('desktop')
  agent.mockReturnValue(
    'Mozilla/5.0 (Linux; Android 10) Chrome/110.0 Mobile Safari/537.36'
  )
  tracker.track('mobile')
  await tracker.flush()
  expect(events()[0]?.context).toMatchObject({
    os: 'Windows',
    browser: 'Edge',
    device_type: 'desktop',
  })
  expect(events()[1]?.context).toMatchObject({
    os: 'Android',
    browser: 'Chrome',
    device_type: 'mobile',
  })
  expect(JSON.stringify(events())).not.toContain('Mozilla')
})

it('sends only the flat context supported by the collector and removes Brew keys from metadata', async () => {
  const tracker = createAnalytics({
    clientId,
    autocapture: false,
    beforeSend: (row) => ({
      ...row,
      context: { ...row.context, os: { label: 'private' }, other: 'private' },
    }),
  })
  clients.push(tracker)
  tracker.track('public', {
    data: [
      'brew_abcdefghijklmnopqrstuvwxyz012345',
      'bwh_abcdefghijklmnopqrstuvwxyz012345',
      'ok',
    ],
  })
  await tracker.flush()
  expect(events()[0]?.properties).toEqual({ data: ['ok'] })
  expect(events()[0]?.context).not.toHaveProperty('other')
  expect(events()[0]?.context).not.toHaveProperty('os')
})

it('honors individual autocapture switches on named links, downloads and accessible links', async () => {
  document.body.innerHTML =
    '<a href="/private" data-brew-event="clicked">click</a><a href="/private.pdf" id="file" data-brew-event="downloaded">click</a><span role="link">click</span><button>click</button>'
  const tracker = createAnalytics({
    clientId,
    autocapture: { links: false, downloads: false },
  })
  clients.push(tracker)
  for (const selector of ['a', '#file', 'span', 'button']) click(selector)
  await tracker.flush()
  expect(
    events()
      .slice(2)
      .map((row) => row.event)
  ).toEqual(['product.element_clicked'])
})

it('isolates accounts on direct user changes and requires a fresh proof for the new IDs', async () => {
  const onError = vi.fn()
  const tracker = createAnalytics({ clientId, autocapture: false, onError })
  clients.push(tracker)
  tracker.identify('first', {}, 'first_proof')
  tracker.register({ workspace: 'first_only' })
  const original = tracker.getAnonymousId()
  const session = tracker.getSessionId()
  tracker.identify('second', {}, 'wrong_session_proof')
  tracker.track('switch')
  tracker.identify('second', {}, 'new_proof')
  tracker.track('ready')
  await tracker.flush()
  expect(tracker.getAnonymousId()).not.toBe(original)
  expect(tracker.getSessionId()).not.toBe(session)
  const switched = events().find((event) => event.event === 'switch')
  expect(switched?.properties).toEqual({})
  expect(switched).not.toHaveProperty('identityToken')
  expect(JSON.stringify(events())).not.toContain('wrong_session_proof')
  expect(events().at(-1)).toMatchObject({
    userId: 'second',
    identityToken: 'new_proof',
  })
  expect(onError).toHaveBeenCalledWith({ code: 'INVALID_EVENT' })
})

it('propagates opt-out to active local trackers even when storage is unavailable', async () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Unavailable')
  })
  const first = createAnalytics({ clientId, autocapture: false })
  const second = createAnalytics({ clientId, autocapture: false })
  clients.push(first, second)
  second.track('pending')
  first.optOut()
  second.track('revoked')
  await second.flush()
  expect(second.getAnonymousId()).toBeNull()
  expect(fetcher).not.toHaveBeenCalled()
})

it('rejects oversized nested properties before traversing the entire input', async () => {
  const onError = vi.fn()
  const tracker = createAnalytics({ clientId, autocapture: false, onError })
  clients.push(tracker)
  let visits = 0
  const item = {
    get description() {
      visits++
      return 'a'.repeat(1024)
    },
  }
  const group = Array.from({ length: 32 }, () => item)
  tracker.track('wide', {
    groups: Array.from({ length: 32 }, () => group),
  })
  await tracker.flush()
  expect(visits).toBeLessThan(40)
  expect(fetcher).not.toHaveBeenCalled()
  expect(onError).toHaveBeenCalledExactlyOnceWith({ code: 'INVALID_EVENT' })
})
