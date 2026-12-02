import { http, HttpResponse } from 'msw'
import { describe, expect, expectTypeOf, it } from 'vitest'

import { BrewApiError } from '../../../src/core/errors'
import type {
  BrewRawResponse,
  ContentAnimationRequest,
  ContentAnimationResponse,
} from '../../../src/index'
import { createAnimation } from '../../../src/resources/content/animation'
import { makeTestHttpClient } from '../../helpers/http-client'
import { server } from '../../msw/server'

const ANIMATION_URL = 'https://brew.new/api/v1/content/animation'

const SCENE = {
  title: 'Spring sale countdown',
  format: 'email',
  html: '<div class="badge">Sale</div>',
  css: '.badge { color: var(--brand-primary); }',
  script:
    'export default function build({ root, anime }) { return anime.createTimeline({ loop: 1 }) }',
  fps: 20,
  seed: 7,
} satisfies ContentAnimationRequest

const RENDERED = {
  gifUrl: 'https://cdn.brew.new/motion/k123/spring-sale.gif',
  stillUrl: 'https://cdn.brew.new/motion/k123/spring-sale.png',
  mp4Url: null,
  contactSheetUrl: 'https://cdn.brew.new/motion/k123/spring-sale-sheet.png',
  sceneUrl: 'https://cdn.brew.new/motion/k123/spring-sale.json',
  format: 'email',
  width: 1200,
  height: 600,
  displayWidth: 600,
  durationMs: 2400,
  frameCount: 48,
  gifBytes: 812_345,
  notes: [],
} satisfies ContentAnimationResponse

describe('content.animation', () => {
  it('posts the scene to /v1/content/animation and returns the hosted URLs', async () => {
    let captured: Request | undefined
    server.use(
      http.post(ANIMATION_URL, ({ request }) => {
        captured = request.clone()
        return HttpResponse.json(RENDERED)
      })
    )

    const { client } = makeTestHttpClient()
    const result = await createAnimation(client)(SCENE)

    expect(await captured!.json()).toEqual(SCENE)
    expect(captured?.headers.get('idempotency-key')).toBeTruthy()
    expect(result).toEqual(RENDERED)
    expectTypeOf(result).toEqualTypeOf<ContentAnimationResponse>()
  })

  it('returns status and headers with raw: true', async () => {
    server.use(
      http.post(ANIMATION_URL, () =>
        HttpResponse.json(RENDERED, { headers: { 'x-request-id': 'req_anim' } })
      )
    )

    const { client } = makeTestHttpClient()
    const raw = await createAnimation(client)(SCENE, { raw: true })

    expect(raw.status).toBe(200)
    expect(raw.requestId).toBe('req_anim')
    expect(raw.data.gifUrl).toBe(RENDERED.gifUrl)
    expectTypeOf(raw).toEqualTypeOf<BrewRawResponse<ContentAnimationResponse>>()
  })

  it('surfaces a scene that fails to render as a typed 422 naming the script', async () => {
    server.use(
      http.post(ANIMATION_URL, () =>
        HttpResponse.json(
          {
            error: {
              code: 'CONTENT_OPERATION_FAILED',
              type: 'invalid_request',
              message: 'The scene never ends: give the timeline a finite loop.',
              param: 'script',
              suggestion: 'See the message.',
              docs: 'https://docs.brew.new/api-reference/api/errors',
            },
          },
          { status: 422 }
        )
      )
    )

    const { client } = makeTestHttpClient()
    const error = await createAnimation(client)(SCENE).catch(
      (caught: unknown) => caught
    )

    expect(error).toBeInstanceOf(BrewApiError)
    expect((error as BrewApiError).status).toBe(422)
    expect((error as BrewApiError).code).toBe('CONTENT_OPERATION_FAILED')
    expect((error as BrewApiError).param).toBe('script')
  })
})
