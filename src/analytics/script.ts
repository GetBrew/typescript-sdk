import { createAnalytics, type Analytics } from './index'

declare global {
  interface Window {
    brewAnalytics?: Analytics
  }
}

const script = document.currentScript
if (script instanceof HTMLScriptElement && !window.brewAnalytics) {
  const { clientId, brandId, requireConsent } = script.dataset
  if (clientId) {
    window.brewAnalytics = createAnalytics({
      clientId,
      ...(brandId ? { brandId } : {}),
      requireConsent:
        requireConsent !== undefined && requireConsent !== 'false',
    })
  }
}
