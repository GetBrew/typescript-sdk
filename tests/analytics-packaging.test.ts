import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { it, expect } from 'vitest'
import { createAnalytics } from '../src/analytics'
it('is safe on the server, excludes secret-bearing resources and ships a small script', async () => {
  const tracker = createAnalytics({
    clientId: 'brew_client_0123456789abcdef0123456789abcdef',
  })
  expect(tracker.getAnonymousId()).toBeNull()
  await tracker.shutdown()
  for (const path of [
    'dist/analytics/v1.js',
    'dist/analytics.js',
    'dist/analytics.cjs',
  ]) {
    const source = readFileSync(path, 'utf8')
    expect(source).not.toMatch(
      /createBrewClient|\/v1\/contacts|createEmailCanvas|react\/jsx/
    )
    expect(gzipSync(source).length).toBeLessThan(15 * 1024)
  }
})

it('rejects server credentials and type checks the published tracking example', async () => {
  const clientId = 'brew_client_0123456789abcdef0123456789abcdef'
  expect(() =>
    createAnalytics({
      clientId,
      // @ts-expect-error Server credentials are forbidden.
      apiKey: 'brew_never_allowed',
    })
  ).toThrow(/publishable/)
  const analytics = createAnalytics<{ project_created: { plan: string } }>({
    clientId,
  })
  analytics.track('project_created', { plan: 'trial' })
  // @ts-expect-error Properties are required.
  analytics.track('project_created')
  // @ts-expect-error Plan must be a string.
  analytics.track('project_created', { plan: 123 })
  // @ts-expect-error Unknown event name.
  analytics.track('other')
  await analytics.shutdown()
})
