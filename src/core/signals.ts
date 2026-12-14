export type AttemptSignal = {
  readonly signal: AbortSignal
  readonly fetchSignal: AbortSignal
  readonly timeoutSignal: AbortSignal
  readonly discard: () => void
  readonly release: () => void
}

export function createAttemptSignal({
  timeoutMs,
  callerSignal,
}: {
  readonly timeoutMs: number
  readonly callerSignal: AbortSignal | undefined
}): AttemptSignal {
  const deadline = new AbortController()
  const timeoutSignal = deadline.signal
  const transport = new AbortController()
  const combined =
    callerSignal === undefined
      ? undefined
      : anySignal({ signals: [callerSignal, timeoutSignal] })
  const signal = combined?.signal ?? timeoutSignal
  const abortFetch = (): void => {
    transport.abort(signal.reason)
  }
  if (signal.aborted) abortFetch()
  else signal.addEventListener('abort', abortFetch, { once: true })
  const timer = Number.isFinite(timeoutMs)
    ? setTimeout(() => {
        deadline.abort(
          new DOMException('The operation timed out.', 'TimeoutError')
        )
      }, timeoutMs)
    : undefined
  return {
    signal,
    fetchSignal: transport.signal,
    timeoutSignal,
    release: () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', abortFetch)
      combined?.release?.()
    },
    discard: () => {
      clearTimeout(timer)
      transport.abort(
        new DOMException(
          'The SDK discarded this response to retry the request.',
          'AbortError'
        )
      )
    },
  }
}

type AbortRelay = {
  readonly signal: AbortSignal
  readonly active: Set<AbortController>
  readonly forward: () => void
}

const relays = new WeakMap<AbortSignal, AbortRelay>()

function relayFor(source: AbortSignal): AbortRelay {
  const existing = relays.get(source)
  if (existing) return existing
  const signal =
    typeof AbortSignal.any === 'function' ? AbortSignal.any([source]) : source
  const active = new Set<AbortController>()
  const forward = (): void => {
    for (const controller of active) controller.abort(signal.reason)
    active.clear()
  }
  const relay = { signal, active, forward }
  relays.set(source, relay)
  return relay
}

export function combineCallerSignals({
  signals,
}: {
  readonly signals: ReadonlyArray<AbortSignal | undefined>
}): {
  readonly signal: AbortSignal | undefined
  readonly release?: () => void
} {
  const present = signals.filter(
    (signal): signal is AbortSignal => signal !== undefined
  )
  if (!present.length) return { signal: undefined }
  return linkSignals({ signals: present })
}

export function anySignal({
  signals,
}: {
  readonly signals: readonly [AbortSignal, ...Array<AbortSignal>]
}): { readonly signal: AbortSignal; readonly release?: () => void } {
  if (typeof AbortSignal.any === 'function') {
    return { signal: AbortSignal.any([...signals]) }
  }

  return linkSignals({ signals })
}

function linkSignals({
  signals,
}: {
  readonly signals: ReadonlyArray<AbortSignal>
}): { readonly signal: AbortSignal; readonly release?: () => void } {
  const controller = new AbortController()
  const alreadyAborted = signals.find((signal) => signal.aborted)
  if (alreadyAborted !== undefined) {
    controller.abort(alreadyAborted.reason)
    return { signal: controller.signal }
  }

  const subscriptions = signals.map(relayFor)
  for (const { signal, active, forward } of subscriptions) {
    if (active.size === 0) {
      signal.addEventListener('abort', forward, { once: true })
    }
    active.add(controller)
  }
  return {
    signal: controller.signal,
    release: () => {
      for (const { signal, active, forward } of subscriptions) {
        if (active.delete(controller) && active.size === 0) {
          signal.removeEventListener('abort', forward)
        }
      }
    },
  }
}

export function throwReason({ reason }: { readonly reason: unknown }): never {
  throw reason
}

export function defaultSleep({
  ms,
  signal,
}: {
  readonly ms: number
  readonly signal: AbortSignal | undefined
}): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted === true) {
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the caller's reason, verbatim (see throwReason).
      reject(signal.reason)
      return
    }
    const onAbort = (): void => {
      clearTimeout(timer)
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the caller's reason, verbatim (see throwReason).
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}
