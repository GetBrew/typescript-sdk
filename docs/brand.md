# `brew.brand`

The active brand's design context and extraction readiness. This is a
singleton resource for the current request: a brand-scoped key uses its bound
brand, while an organization-scoped key uses the brand pinned with
`withBrand(id)` or `brandId`. Use [`brew.brands`](./brands.md) to discover and
manage brands.

| Method                        | HTTP                                | Scope    |
| ----------------------------- | ----------------------------------- | -------- |
| [`get`](#get)                 | `GET /v1/brand`                     | none     |
| [`patch`](#patch)             | `PATCH /v1/brand`                   | `emails` |
| [`getImages`](#getimages)     | `GET /v1/brand/images`              | `emails` |
| [`deleteImage`](#deleteimage) | `DELETE /v1/brand/images/{assetId}` | `emails` |

`patch` is also exported as `update` (same function).

> **Changed in 10.0.0.** The response is the brand row FLAT — there is no
> `{ brand: … }` wrapper. `result.brand.ready` is now `result.ready`. Same
> for `brew.brands.get({ brandId })`.

## Shared types

The SDK exports `Brand` for the base fields and `BrandGetResponse` for the
full result of `brew.brand.get()`. Both include `ready`, `status` and the
optional `progress`, `phase` and `error` fields. The `BrandStatus` type covers
`extracting`, `completed`, `failed` and `deleting`.

---

## `get`

Fetch the active brand. Check `ready` before generating or sending. Those
paths return `422 BRAND_NOT_READY` until extraction finishes. A deleted,
unknown, or cross-organization brand returns `404 BRAND_NOT_FOUND`.

```ts
const brand = await brew.brand.get()

if (!brand.ready) {
  if (brand.status === 'extracting') {
    throw new Error('Brand is extracting. Wait and try again.')
  }
  if (brand.status === 'deleting') {
    throw new Error('Brand is being deleted. Choose another brand.')
  }
  throw new Error(brand.error ?? 'Check your brand setup in Brew.')
}
```

The response always carries `identity` (structured brand facts: saved name,
tagline, description, links). Embed the rest of the design context in the
same call with `include` — any subset of `emailDesign` / `imageStyle` (the
markdown design system the email agent follows) and `logos` (the CDN logo
set). Naming `identity` is accepted and changes nothing. Accepts an array or
a comma string; the SDK sends it as the single comma-separated `?include=`
value the API expects.

```ts
const { brandId, identity, emailDesign, logos } = await brew.brand.get({
  include: ['emailDesign', 'logos'],
})
```

## `patch`

Update the bound brand's design context. Supply at least one of `identity`
(shallow-merged onto the stored identity), `emailDesign`, or `imageStyle`
(the latter two are markdown documents that replace the whole document).
Returns the same flat row as `get`, echoing only the touched fields. Also available as `brew.brand.update(...)`.

```ts
const result = await brew.brand.patch({
  identity: { tagline: 'Ship faster.' },
  emailDesign: '# Email design\n\n...',
})
```

## `getImages`

Page through the brand's asset library as the Assets page shows it: logos,
brand images and images made with Brew, under `{ data, pagination }`. Each
row carries its `assetId`, `kind`, `url`, dimensions and `addedAt`.

```ts
const { data, pagination } = await brew.brand.getImages({
  kind: 'generated',
  limit: 50,
})

const hits = await brew.brand.getImages({ q: 'team photo', kind: 'brand' })
```

`kind` is `logo`, `brand` or `generated`; logos are not searchable. The
`type` and `aspectRatio` filters were retired by the API, which answers
`400` naming `kind`; every image still carries its `width` and `height`.

To add images, use `brew.content.addImage({ imageUrl })` for a public URL
or `brew.content.uploadImage({ file, fileName })` for a local file (see the
[README](../README.md#images-upload-add-delete)). Both return the new
row's `assetId`.

## `deleteImage`

Remove one image from the library and from image search, as Delete image
on the Assets page does. Pass the `assetId` a `getImages` row carries. Free.

```ts
const { assetId, deleted } = await brew.brand.deleteImage('5bc912f9')
```

The file stays hosted at its URL, so emails already using it keep
rendering; it is only no longer offered for new designs. An `assetId` not
in the library resolves `deleted: false` and changes nothing, so repeating
the call is safe. A logo answers `400 INVALID_REQUEST`: manage logos on
the Assets page in Brew.
