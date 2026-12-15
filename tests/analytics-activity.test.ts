// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createAnalytics } from '../src/analytics'

const clientId = 'brew_client_0123456789abcdef0123456789abcdef'
const clients: Array<{ shutdown: () => Promise<void> }> = []

afterEach(async () => {
  await Promise.all(clients.splice(0).map((tracker) => tracker.shutdown()))
  document.body.replaceChildren()
  localStorage.clear()
  vi.useRealTimers()
})

it('samples an active visit just once even when it was not selected', () => {
  vi.useFakeTimers()
  const draw = vi.spyOn(Math, 'random').mockReturnValue(0.95)
  const beforeSend = vi.fn(() => null)
  const tracker = createAnalytics({ clientId, sampleRate: 0.5, beforeSend })
  clients.push(tracker)
  const first = tracker.getSessionId()
  expect(first).toBeTruthy()
  draw.mockReturnValue(0.1)
  for (let i = 0; i < 4; i++) {
    vi.setSystemTime(Date.now() + 20 * 60_000)
    tracker.track('reading')
    expect(tracker.getSessionId()).toBe(first)
  }
  expect(beforeSend).not.toHaveBeenCalled()
  vi.setSystemTime(Date.now() + 30 * 60_000)
  tracker.track('returning')
  expect(tracker.getSessionId()).not.toBe(first)
  expect(beforeSend).toHaveBeenCalledWith(
    expect.objectContaining({ event: 'returning' })
  )
})

it.each(['', 'signup_started'])(
  'ignores a slotted form inside an opted-out shadow wrapper (%s)',
  (name) => {
    const host = document.createElement('div')
    const form = document.createElement('form')
    if (name) form.setAttribute('data-brew-event', name)
    host.append(form)
    const shadow = host.attachShadow({ mode: 'open' })
    shadow.innerHTML = '<section data-brew-ignore><slot></slot></section>'
    document.body.append(host)
    const beforeSend = vi.fn(() => null)
    const tracker = createAnalytics({ clientId, beforeSend })
    clients.push(tracker)
    beforeSend.mockClear()
    form.dispatchEvent(new SubmitEvent('submit', { bubbles: true }))
    expect(beforeSend).not.toHaveBeenCalled()
    shadow.querySelector('section')!.removeAttribute('data-brew-ignore')
    form.dispatchEvent(new SubmitEvent('submit', { bubbles: true }))
    expect(beforeSend).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ event: name || 'product.form_submitted' })
    )
  }
)
