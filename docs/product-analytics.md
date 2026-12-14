# Product analytics

Install `@brew.new/sdk@^14.1.0` for the browser and server analytics APIs. Choose **Integrations → Brew Analytics** in Brew. Copy the client ID for your brand and add your app's exact origin. Include the port when developing on localhost. Enable analytics access independently of the embedded canvas.

## Browser

Import the dedicated browser entry once in your app. Include `brandId` when using an organization-wide client ID. Initialization starts collection immediately unless you set `requireConsent: true`. This example waits for consent.

```ts
import { createAnalytics } from '@brew.new/sdk/analytics'

type ProductEvents = { project_created: { seats: number } }
const analytics = createAnalytics<ProductEvents>({
  clientId: 'brew_client_0123456789abcdef0123456789abcdef',
  requireConsent: true,
  autocapture: { forms: false },
  beforeSend: (event) => (event.context.path === '/private' ? null : event),
  onError: ({ code }) => console.warn(code),
})

export function grantConsent() {
  analytics.optIn()
  analytics.register({ plan: 'trial' })
}

export function recordCreation(seats: number) {
  analytics.track('project_created', { seats })
}
```

Use **Product analytics → Catalog → Export event types** to download an inferred `ProductEvents` type from your observed properties. Review the optional fields before adopting it in your project.

The `autocapture` switches are `sessions`, `pageViews`, `pageLeaves`, `forms`, `clicks`, `links` and `downloads`. Set `autocapture: false` for explicit events only. Name a click with `data-brew-event="invite_clicked"`. Exclude a subtree with `data-brew-ignore`. Automatic metadata includes a filtered path, referrer hostname, viewport, browser, OS, device category, locale, time zone, SDK version and selected campaign tags (`utm_source`, `utm_medium` and `utm_campaign`). Omit sensitive slugs using `beforeSend`. Avoid personal data, credentials and free text in custom properties.

The default stores anonymous and session IDs in local storage. If storage is unavailable, the tracker uses memory and reports `STORAGE_UNAVAILABLE`. Active trackers on the same page still share revocation and reset. In this case your app must restore the consent choice on reload. Instances sharing that storage, client ID and brand coordinate opt-out and reset. Use `persistence: 'memory'` to keep state in a single tracker and let your application manage consent across reloads. Sessions expire after 30 minutes of inactivity. `sampleRate` controls the fraction of sessions collected from 0 to 1. A rate of 0 disables collection and session creation.

Put custom metadata in `properties` or use `register`. The collector accepts a fixed set of browser context fields. Unknown context fields are removed. Each properties object supports up to 64 keys, nesting to depth 4 and strings up to 2,048 characters. Use keys of up to 64 letters, digits or underscores, beginning with a letter. The SDK filters sensitive fields before sending. Review your data collection and consent rules before enabling tracking.

| Method                               | Behavior                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `register(properties)`               | Merge shared properties for subsequent events. Per-event values win.                                               |
| `identify(userId, traits?, token?)`  | Attach an opaque app user ID, optional traits and a server-issued proof. Browser assertions alone stay unverified. |
| `getAnonymousId()`, `getSessionId()` | Read browser identifiers. Returns `null` before consent or outside the browser.                                    |
| `reset()`                            | Clear identity and shared properties and rotate both IDs on account change.                                        |
| `optOut()`                           | Clear pending events and identifiers, stop capture and remember opt-out when storage is available.                 |
| `optIn()`                            | Start or resume capture.                                                                                           |
| `flush()`                            | Wait for pending sends and bounded retries. Check `onError` for failures.                                          |
| `shutdown()`                         | Release listeners and flush. Create a fresh instance to restart.                                                   |

Batches contain at most 20 events and 32 KiB. The SDK flushes after five seconds and attempts a keepalive flush when the page hides. Transient failures get up to two retries. A `413` response splits the batch and retries smaller groups. A single event that still gets `413` is dropped and reported to `onError`. Each event keeps its original ID on retries.

While offline, `flush()` returns with queued events held in memory for up to five minutes. The SDK resumes on reconnect. It holds up to 200 events or 512 KiB. Watch `onError` for `QUEUE_FULL` and `OFFLINE_EXPIRED`. Opting out, closing the page or shutting down the SDK discards unsent offline events. Use the server SDK for business events you need to reconcile.

You can self-host `dist/analytics/v1.js` from the installed package. Add `data-client-id` to the script tag and, if needed, `data-brand-id` and `data-require-consent="true"`. Use `window.brewAnalytics` after the script loads.

## Server

Create a **Product analytics only** key for the selected brand. Keep it on the server. For organization keys, select a brand with `.withBrand(brandId)`.

```ts
import { createBrewClient } from '@brew.new/sdk'

const brew = createBrewClient({ apiKey: process.env.BREW_API_KEY! })
const receipt = await brew.productEvents.track({
  event: 'project_created',
  eventId: 'create_prj_123',
  userId: 'usr_123',
  properties: { seats: 3 },
})

for (const entry of receipt.results) {
  if (entry.status === 'rejected') console.warn(entry.index, entry.code)
}
```

| Method                                                              | POST path                           | Limit               |
| ------------------------------------------------------------------- | ----------------------------------- | ------------------- |
| `track(input)`                                                      | `/v1/product-events`                | 32 KiB              |
| `trackBatch({ events })`                                            | `/v1/product-events/batch`          | 100 events, 512 KiB |
| `identify({ userId, anonymousId?, email?, traits? })`               | `/v1/product-events/identify`       | 32 KiB              |
| `createIdentityToken({ userId, clientId, anonymousId, sessionId })` | `/v1/product-events/identity-token` | 4 KiB               |

Provide a `userId` or `anonymousId` per event. Send an ISO `occurredAt` when the timestamp differs from receipt time. Preserve `eventId` on redelivery. The first three methods support [request options](../README.md) and return `accepted`, `duplicates`, `rejected` and zero-based `results`. Acceptance means queued. The token method disables automatic retries by default and returns `token` and `expiresAt`.

Call `reset()` on logout and before switching accounts, then read the new anonymous and session IDs before requesting a proof. If a running tracker sees a different user ID without a reset, it rotates the IDs and clears shared properties. A proof for the previous IDs is discarded with `INVALID_EVENT`. Request a fresh proof and call `identify` again.

Authenticate the account in your application before linking a person. Use the authenticated account's ID and verified email for server `identify`. Pass only the browser's anonymous and session IDs from the request to `createIdentityToken` alongside your configured client ID and authenticated user ID. Return the short-lived token to that browser with caching disabled. Call `analytics.identify(userId, traits, token)` there. Refresh before expiry or when the session changes. Tokens expire after 30 minutes. Identification does not grant permission to send marketing email.

[Setup and identity examples](https://docs.brew.new/sdks/typescript/product-analytics) cover React, Next.js, script installation and troubleshooting. Check **Product analytics → Live** for processed events and choose **Development** for localhost traffic.
