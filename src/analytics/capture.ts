import { isEventName, pageContext } from './privacy'
import type { AnalyticsProperties, AutocaptureOptions } from './types'

type Emit = (
  event: string,
  props?: AnalyticsProperties,
  page?: AnalyticsProperties
) => void
const observers = new Set<() => void>()
let restoreHistory: (() => void) | undefined
function watchNavigation(callback: () => void) {
  if (!observers.size) {
    const methods: Record<'pushState' | 'replaceState', History['pushState']> =
      history
    const { pushState, replaceState } = methods
    const originalPush = Object.getOwnPropertyDescriptor(history, 'pushState')
    const originalReplace = Object.getOwnPropertyDescriptor(
      history,
      'replaceState'
    )
    function restore(
      key: 'pushState' | 'replaceState',
      original: PropertyDescriptor | undefined
    ) {
      if (original) Reflect.defineProperty(history, key, original)
      else Reflect.deleteProperty(history, key)
    }
    const notify = () => observers.forEach((handler) => handler())
    function wrap(method: History['pushState']): History['pushState'] {
      return function (this: History, ...args) {
        method.apply(this, args)
        notify()
      }
    }
    const push = wrap(pushState)
    const replace = wrap(replaceState)
    Reflect.set(history, 'pushState', push)
    Reflect.set(history, 'replaceState', replace)
    window.addEventListener('popstate', notify)
    restoreHistory = () => {
      if (history.pushState === push) restore('pushState', originalPush)
      if (history.replaceState === replace)
        restore('replaceState', originalReplace)
      window.removeEventListener('popstate', notify)
    }
  }
  observers.add(callback)
  return () => {
    observers.delete(callback)
    if (!observers.size) restoreHistory?.()
  }
}

const ignored =
  '[data-brew-ignore],input,textarea,select,[contenteditable]:not([contenteditable="false"])'
const downloads =
  /\.(?:zip|gz|csv|pdf|pptx?|xlsx?|docx?|mp[34]|dmg|exe|tar|apk)$/i
export function capture(
  settings: AutocaptureOptions | false,
  emit: Emit,
  flush: () => void
) {
  function trackablePath(event: Event) {
    const path = event
      .composedPath()
      .filter((entry): entry is Element => entry instanceof Element)
    if (path.some((entry) => entry.matches(ignored))) return
    return path
  }
  const onClick = (e: MouseEvent) => {
    if (!settings) return
    const path = trackablePath(e)
    if (!path) return
    const target = path.find((entry) =>
      entry.matches(
        '[data-brew-event]:not(form),a[href],button,[role=button],[role=link]'
      )
    )
    if (!target) return
    const name = target.getAttribute('data-brew-event')
    const custom = name && isEventName(name) ? name : undefined
    if (target instanceof HTMLAnchorElement) {
      if (!['https:', 'http:'].includes(target.protocol)) return
      if (target.hasAttribute('download') || downloads.test(target.pathname)) {
        if (settings.downloads !== false)
          emit(custom ?? 'product.file_downloaded')
      } else if (settings.links !== false) {
        emit(custom ?? 'product.link_clicked', {
          external: target.origin !== location.origin,
        })
      }
      return
    }
    if (target.getAttribute('role') === 'link') {
      if (settings.links !== false) emit(custom ?? 'product.link_clicked')
      return
    }
    if (custom) {
      if (settings.clicks !== false) emit(custom)
      return
    }
    if (settings.clicks !== false)
      emit('product.element_clicked', { element: target.tagName.toLowerCase() })
  }
  const onSubmit = (e: SubmitEvent) => {
    if (!(e.target instanceof HTMLFormElement) || !trackablePath(e)) return
    const custom = e.target.getAttribute('data-brew-event')
    emit(custom && isEventName(custom) ? custom : 'product.form_submitted')
  }
  let current: string | null = null
  let page: AnalyticsProperties | undefined
  let enteredAt = 0
  function leave() {
    if (!current) return
    if (settings && settings.pageLeaves !== false) {
      emit(
        'product.page_left',
        { duration_ms: Math.max(0, Date.now() - enteredAt) },
        page
      )
    }
    current = null
    page = undefined
  }
  function resetPageTiming() {
    if (!current) return
    page = pageContext()
    enteredAt = Date.now()
  }
  function view() {
    if (!settings || current === location.pathname) return
    leave()
    current = location.pathname
    resetPageTiming()
    if (settings.pageViews !== false)
      emit('product.page_viewed', undefined, page)
  }
  const hide = () => {
    leave()
    flush()
  }
  const visibility = () => {
    if (document.visibilityState === 'hidden') flush()
  }
  const stop =
    settings && (settings.pageViews !== false || settings.pageLeaves !== false)
      ? watchNavigation(view)
      : undefined
  if (
    settings &&
    (settings.clicks !== false ||
      settings.links !== false ||
      settings.downloads !== false)
  ) {
    document.addEventListener('click', onClick, true)
  }
  if (settings && settings.forms !== false)
    document.addEventListener('submit', onSubmit, true)
  window.addEventListener('pagehide', hide)
  window.addEventListener('pageshow', view)
  document.addEventListener('visibilitychange', visibility)
  view()
  function dispose() {
    stop?.()
    document.removeEventListener('click', onClick, true)
    document.removeEventListener('submit', onSubmit, true)
    window.removeEventListener('pagehide', hide)
    window.removeEventListener('pageshow', view)
    document.removeEventListener('visibilitychange', visibility)
  }
  return { resetPageTiming, dispose }
}
