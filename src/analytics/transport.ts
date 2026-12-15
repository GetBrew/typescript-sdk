import { cancelBody } from '../core/body'
import { computeBackoff, shouldRetry, type RetryCause } from '../core/retry'
import { MAX_BATCH_BYTES } from './limits'
import type { AnalyticsError, AnalyticsEvent } from './types'

type Packet = {
  readonly payload: string
  readonly size: number
  readonly expiresAt: number
  isBatchEnd?: boolean
}
type Report = (error: AnalyticsError) => void
const encoder = new TextEncoder()
const MAX_BATCH = 20
const OFFLINE_TTL = 5 * 60_000

function isOffline() {
  return navigator.onLine === false
}
function retryAfter(headers: Headers) {
  const raw = headers.get('retry-after')
  if (!raw) return
  if (/^\d+$/.test(raw)) return Number(raw) * 1000
  const epoch = Date.parse(raw)
  if (Number.isFinite(epoch)) return Math.max(0, epoch - Date.now())
}
function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const timer = setTimeout(finish, ms)
    signal.addEventListener('abort', finish, { once: true })
  })
}
async function deliver(
  input: {
    url: string
    body: string
    report: Report
    signal: AbortSignal
    keepalive: boolean
    count: number
  },
  attempt = 0
): Promise<'offline' | 'split' | 'done'> {
  const { url, body, report, signal, keepalive: shouldKeepAlive } = input
  if (signal.aborted) return 'done'
  if (isOffline()) return 'offline'
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timeout = setTimeout(abort, 10000)
  signal.addEventListener('abort', abort, { once: true })
  let cause: RetryCause
  try {
    const result = await fetch(url, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: shouldKeepAlive,
      signal: controller.signal,
    })
    if (result.ok) {
      const receipt: unknown = await result.json()
      if (
        receipt &&
        typeof receipt === 'object' &&
        'rejected' in receipt &&
        typeof receipt.rejected === 'number'
      ) {
        if (receipt.rejected > 0)
          report({ code: 'REJECTED', rejected: receipt.rejected })
      } else report({ code: 'TRANSPORT' })
      return 'done'
    }
    cause = {
      kind: 'status',
      status: result.status,
      retryAfterMs: retryAfter(result.headers),
    }
    void cancelBody({ response: result })
  } catch (error) {
    cause = { kind: 'connection' }
    if (error instanceof SyntaxError) cause = { kind: 'parse' }
    if (controller.signal.aborted) cause = { kind: 'timeout' }
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', abort)
  }
  if (signal.aborted) return 'done'
  if (cause.kind === 'status' && cause.status === 413 && input.count > 1)
    return 'split'
  if ((cause.kind === 'connection' || cause.kind === 'timeout') && isOffline())
    return 'offline'
  if (
    !shouldRetry({
      method: 'POST',
      hasIdempotencyKey: true,
      maxRetries: 2,
      shouldRetryOnTimeout: true,
      attempt,
      cause,
    })
  ) {
    if (cause.kind === 'status')
      report({ code: 'REJECTED', status: cause.status })
    else report({ code: 'TRANSPORT' })
    return 'done'
  }
  const delay = computeBackoff({
    attempt,
    baseMs: 500,
    maxMs: 5000,
    ...(cause.kind === 'status' && cause.retryAfterMs !== undefined
      ? { retryAfterMs: cause.retryAfterMs }
      : {}),
  })
  await sleep(delay, signal)
  return deliver(input, attempt + 1)
}

export function createTransport(
  clientId: string,
  brandId: string | undefined,
  report: Report
) {
  const url =
    'https://brew.new/api/collect/v1/events?clientId=' +
    encodeURIComponent(clientId)
  const prefix =
    JSON.stringify({ clientId, brandId }).slice(0, -1) + ',"events":['
  const overhead = encoder.encode(prefix + ']}').length
  const pending: Array<Packet> = []
  let queuedBytes = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const active = new Set<Promise<void>>()
  let inFlight = 0
  const controller = new AbortController()

  function release(packets: ReadonlyArray<Packet>) {
    for (const packet of packets) queuedBytes -= packet.size
  }
  function stopWaiting() {
    clearTimeout(timer)
    timer = undefined
    window.removeEventListener('online', resume)
  }
  function resume() {
    void flush()
  }
  function waitForNetwork() {
    const first = pending[0]
    if (!first || controller.signal.aborted) return
    stopWaiting()
    window.addEventListener('online', resume, { once: true })
    timer = setTimeout(resume, Math.max(0, first.expiresAt - Date.now()))
  }
  function drain(keepalive: boolean): Promise<void> {
    stopWaiting()
    const now = Date.now()
    let expired = 0
    while (expired < pending.length && pending[expired]!.expiresAt <= now)
      expired++
    if (expired) {
      release(pending.splice(0, expired))
      report({ code: 'OFFLINE_EXPIRED', rejected: expired })
    }
    if (!pending.length) return Promise.resolve()
    if (isOffline()) {
      waitForNetwork()
      return Promise.resolve()
    }
    const rows: Array<string> = []
    let bytes = overhead
    for (const next of pending) {
      if (bytes + next.size > MAX_BATCH_BYTES) break
      rows.push(next.payload)
      bytes += next.size
      if (next.isBatchEnd || rows.length === MAX_BATCH) break
    }
    const packets = pending.splice(0, rows.length)
    inFlight += rows.length
    return deliver({
      url,
      body: prefix + rows.join(',') + ']}',
      count: rows.length,
      report,
      signal: controller.signal,
      keepalive,
    }).then((outcome) => {
      inFlight -= rows.length
      if (controller.signal.aborted) return
      if (outcome === 'done') {
        release(packets)
      } else {
        if (outcome === 'split') {
          packets[Math.ceil(packets.length / 2) - 1]!.isBatchEnd = true
          packets[packets.length - 1]!.isBatchEnd = true
        }
        pending.unshift(...packets)
      }
      if (outcome === 'offline' && isOffline()) return waitForNetwork()
      return drain(keepalive)
    })
  }
  async function flush(keepalive = false): Promise<void> {
    if (pending.length && active.size < (keepalive ? 2 : 1)) {
      const sending = drain(keepalive).finally(() => {
        active.delete(sending)
      })
      active.add(sending)
    }
    await Promise.all(active)
  }
  function clear() {
    stopWaiting()
    release(pending.splice(0))
    controller.abort()
  }
  return {
    enqueue(event: AnalyticsEvent) {
      const payload = JSON.stringify(event)
      const size = encoder.encode(payload).length + 1
      if (size + overhead > MAX_BATCH_BYTES) {
        report({ code: 'INVALID_EVENT' })
        return
      }
      if (pending.length + inFlight >= 200 || queuedBytes + size > 512 * 1024) {
        report({ code: 'QUEUE_FULL' })
        return
      }
      pending.push({ payload, size, expiresAt: Date.now() + OFFLINE_TTL })
      queuedBytes += size
      if (isOffline()) {
        waitForNetwork()
      } else if (
        pending.length >= MAX_BATCH ||
        queuedBytes + overhead >= MAX_BATCH_BYTES
      ) {
        void flush()
      } else timer ??= setTimeout(resume, 5000)
    },
    flush,
    clear,
    async shutdown() {
      await flush(true)
      if (pending.length)
        report({ code: 'TRANSPORT', rejected: pending.length })
      clear()
    },
  }
}
