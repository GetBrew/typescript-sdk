# @brew.new/sdk

The official TypeScript SDK for the [Brew API](https://docs.brew.new/api-reference/overview).

[Brew](https://brew.new) is a creative marketing canvas with built-in marketing
infrastructure for teams and AI agents. Email is the channel Brew supports
today.

Use the SDK to put an agent's draft on that canvas. Your team can finish the
email in Brew or [edit it inside your app](./docs/embed.md), send it from your
verified domain, and check which links people clicked before drafting the next
one.

## Install

```bash
npm install @brew.new/sdk
```

With Bun, run `bun add @brew.new/sdk`.

## Quick start

Use Node 20+ on your backend. Create a brand key in [API settings](https://brew.new/settings/api)
and set `BREW_API_KEY`. Keep the key on the server.

Here's how an agent can pick up where your team left off. Find the most
recently updated email that's ready, then read its open comments and past
campaign results.

```ts
import { createBrewClient } from '@brew.new/sdk'

const brew = createBrewClient({
  apiKey: process.env.BREW_API_KEY!,
})

const { data } = await brew.emails.list({ status: 'ready', limit: 1 })
const email = data[0]

if (email) {
  const { emailId } = email
  const [comments, campaigns] = await Promise.all([
    brew.emails.comments.list({ emailId, include: 'messages' }),
    brew.sends.list({ emailId, kind: 'campaign', status: 'completed' }),
  ])
  console.log(email.title, comments.data)
  for (const send of campaigns.data) {
    console.log(send.sendId, send.stats?.clicked)
  }
}
```

The `emailId` stays with the email as your team revises it. Each send has
its own `sendId` and statistics. See [email versions and edits](./docs/emails.md),
[sending](./docs/emails.md#send), and [campaign results](./docs/sends.md).

## Work with contacts

Use the same client to create or update a contact, read it back, and
search by a custom field. This example writes a contact to your brand.

```ts
const contact = await brew.contacts.upsert({
  email: 'jane@example.com',
  firstName: 'Jane',
  customFields: { plan: 'enterprise' },
})

const found = await brew.contacts.get('jane@example.com')

const { data: matches } = await brew.contacts.search({
  filters: [
    { field: 'customFields.plan', operator: 'equals', value: 'enterprise' },
  ],
})
```

## Request behavior

- `BrewApiError` covers non-2xx responses. `BrewTimeoutError` and
  `BrewConnectionError` cover timeouts and connection failures.
- `timeoutMs` and `signal` cover the whole request, including the response body.
- Retries use exponential backoff with jitter. Replayable POST requests keep
  the same `Idempotency-Key` across attempts. Check the
  [replay limits](./docs/retries-and-idempotency.md) before retrying a write.

Collection reads generally use `list(query)` for a page and `get(id)` for a
bare row. Some resources take an options object instead; use each method's
typed signature. Unknown identifiers return a `404`.

> **Upgrading from 10.x?** 11.0.0 turns `emails.previewClients` into a
> rendering job you poll with `emails.getClientPreview`, and drops the
> deprecated `verificationStatus` mirror on contacts. **From 9.x?** 10.0.0
> tracks the public API v1 cleanup. Read the [CHANGELOG](./CHANGELOG.md) for
> both migrations.

## Images: upload, add, delete

The brand image library is what the email agent searches when it designs.
Adding and deleting images is free.

```ts
import { openAsBlob } from 'node:fs'

const logo = await brew.content.uploadImage({
  file: await openAsBlob('./assets/logo.png'),
  fileName: 'logo.png',
})

const hero = await brew.content.addImage({
  imageUrl: 'https://acme.com/hero.jpg',
})

await brew.brand.deleteImage(hero.assetId)
```

Pass a `Blob`, `File`, `ArrayBuffer`, or `Uint8Array` to `uploadImage` (up to
20 MB for PNG, JPEG, GIF, WebP, AVIF, and TIFF, or 2 MB for SVG). Pass
`contentType` when the file name has no matching extension; an empty or
oversized file throws a `TypeError` before any request. The SDK uploads bytes
to the signed URL without your API key and retries that transfer without
replacing the first file, while never retrying opening the upload by default
because each attempt reserves one of the brand's 20 slots for 15 minutes (call
`uploadImage` again if opening fails).

To manage the upload yourself, call
`brew.content.createImageUpload({ fileName, contentType, size })`, POST the raw
bytes to its `uploadUrl` within 15 minutes, and call
`brew.content.addImage({ uploadId })`. If the final `addImage` answer is lost,
its transport error exposes `uploadId` and `idempotencyKey` (SDK 13.4.0+):
recover with `brew.content.addImage({ uploadId }, { idempotencyKey })` on the
same brand client, since calling `uploadImage` again opens a new upload and
reusing the original key there causes `IDEMPOTENCY_CONFLICT`. See
[Recovering an image upload](./docs/retries-and-idempotency.md#recovering-an-image-upload)
for a typed recovery example and the replay limits; older clients must retain
the upload ID when using the explicit upload steps.

## Pointing at a different environment

`baseUrl` is configurable. By default it points at production
(`https://brew.new/api`), but you can override it for staging, local
development, or a custom proxy:

```ts
const brew = createBrewClient({
  apiKey: process.env.BREW_API_KEY!,
  baseUrl: process.env.BREW_API_URL ?? 'https://brew.new/api',
})
```

Common values:

- `https://brew.new/api` (production, default)
- `https://staging.brew.new/api` (staging)
- `http://localhost:3000/api` (local development)

Trailing slashes are normalized either way. See
[`docs/configuration.md`](./docs/configuration.md) for the full list of
config options (`timeoutMs`, `maxRetries`, `retryOnTimeout`, `signal`,
`userAgent`, custom `fetch`, etc.).

## Embed the canvas

Use [`EmailCanvas`](./docs/embed.md) from `@brew.new/sdk/react` or the
plain JavaScript iframe controller from `@brew.new/sdk/embed`.
Pass a publishable `clientId` and either a `groupId` or an `emailId`.
The browser needs no Clerk keys or API keys.

In SDK 13.2+, pass `brandId` to reuse an organization-wide client ID across
current and future brands. You can also limit a client app to one brand.
Try the [embedded canvas demo](./examples/embedded-email-canvas/README.md).

## Documentation

| Topic                              | File                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------- |
| Analytics resource                 | [`docs/analytics.md`](./docs/analytics.md)                             |
| Automations resource               | [`docs/automations.md`](./docs/automations.md)                         |
| Audiences resource                 | [`docs/audiences.md`](./docs/audiences.md)                             |
| Brand resource                     | [`docs/brand.md`](./docs/brand.md)                                     |
| Brands (lifecycle)                 | [`docs/brands.md`](./docs/brands.md)                                   |
| Chats resource                     | [`docs/chats.md`](./docs/chats.md)                                     |
| Client configuration               | [`docs/configuration.md`](./docs/configuration.md)                     |
| Contacts resource                  | [`docs/contacts.md`](./docs/contacts.md)                               |
| Domains resource                   | [`docs/domains.md`](./docs/domains.md)                                 |
| Webhooks resource                  | [`docs/webhooks.md`](./docs/webhooks.md)                               |
| Website tracking resource          | [`docs/website-tracking.md`](./docs/website-tracking.md)               |
| Emails resource (+ send)           | [`docs/emails.md`](./docs/emails.md)                                   |
| Fields resource                    | [`docs/fields.md`](./docs/fields.md)                                   |
| Insights resource                  | [`docs/insights.md`](./docs/insights.md)                               |
| Integrations resource              | [`docs/integrations.md`](./docs/integrations.md)                       |
| Notifications resource             | [`docs/notifications.md`](./docs/notifications.md)                     |
| Error handling                     | [`docs/errors.md`](./docs/errors.md)                                   |
| Retries + idempotency              | [`docs/retries-and-idempotency.md`](./docs/retries-and-idempotency.md) |
| Sends resource (reads + lifecycle) | [`docs/sends.md`](./docs/sends.md)                                     |
| Templates resource                 | [`docs/templates.md`](./docs/templates.md)                             |
| Flows resource                     | [`docs/flows.md`](./docs/flows.md)                                     |
| Development + OpenAPI sync         | [`docs/development.md`](./docs/development.md)                         |
| **Releasing a new version**        | [`RELEASING.md`](./RELEASING.md)                                       |

> `brew.brand.*` reads the current brand's design system, identity, and
> extraction readiness. `brew.brands.*`
> (plural) is the organization-level lifecycle: list, create, and poll brands.
>
> An API key is scoped either to one brand or to the whole organization. A
> brand-scoped key resolves its brand automatically. An organization-scoped key
> must name one per request. Pass `brandId` in the client config, or pin one
> with `client.withBrand(id)`. There is no default brand: omitting it returns
> `400 BRAND_ID_REQUIRED`.
>
> ```ts
> const brew = createBrewClient({ apiKey: process.env.BREW_API_KEY! })
> const { data: brands } = await brew.brands.list()
> const brand = brands[0]
> if (brand) {
>   const scoped = brew.withBrand(brand.brandId)
>   await scoped.emails.list()
> }
> ```

## Development

Use Node 20.19 or newer, Bun from `package.json#packageManager`, and Python
3.10+ with pip for the comment-check grammars.

```bash
bun install
bun run comments:setup
bun tsc
bun lint
bun run format
bun run test
bun run build
```

Full contribution + testing conventions live in [`AGENTS.md`](./AGENTS.md).
The big one: every change is driven red → green via vitest + MSW, no
exceptions for "trivial" pure functions.

## License

MIT
