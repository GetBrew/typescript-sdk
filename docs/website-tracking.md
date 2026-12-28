# Website tracking

`brew.websiteTracking` starts and reads automated visits to a website: a page
inspection, an account signup or a newsletter enrollment. A run captures
screenshots and the emails the site sends afterwards, then turns them into
insights. Select a brand when you use an organization credential.

```ts
async function trackNewsletter(siteUrl: string) {
  const { runs } = await brew.websiteTracking.createRun({
    url: siteUrl,
    preset: 'newsletter',
  })
  const runId = runs[0]?.runId
  if (!runId) {
    return
  }
  const run = await brew.websiteTracking.getRun({
    runId,
    include: ['timeline', 'emails'],
  })
  console.log(run.outcome)
}
```

Pass a site that has a newsletter signup form. A run on a site without one still
costs credits, and there is nothing to enroll in.

`createRun` returns once the runs are queued. Poll `getRun` until `outcome` is
`succeeded`, `failed` or `cancelled`. Leave out `include` to get every section.

| Method                                                 | What it does                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| `createRun(input, options?)`                           | Starts up to 10 runs. Costs 15 credits per new target.              |
| `listRuns({ preset?, outcome?, … }, options?)`         | Lists runs, newest first.                                           |
| `getRun({ runId, include? }, options?)`                | Reads one run.                                                      |
| `listArtifacts({ runId, stage?, kind?, … }, options?)` | Lists screenshots, recordings and DOM snapshots.                    |
| `getInsights({ runId, version? }, options?)`           | Reads the insights, or a pending bundle while they are being made.  |
| `listEmails({ runId, stage?, … }, options?)`           | Lists the emails a run captured.                                    |
| `retryRun({ runId }, options?)`                        | Queues another attempt for a failed or cancelled run. Uses credits. |
| `cancelRun({ runId }, options?)`                       | Stops a queued or running attempt.                                  |
| `setCollection({ runId, collectionState }, options?)`  | Sets email collection to `active`, `paused` or `ended` (permanent). |
| `refreshInsights({ runId }, options?)`                 | Makes new insights. Costs 5 credits when a new synthesis starts.    |

The list methods return `nextCursor` and `isDone` instead of `pagination`. Pass
`nextCursor` back as `cursor` until `isDone` is `true`.

Every method takes the shared `RequestOptions`, including `raw: true`. The
`POST` methods replay a repeated `idempotencyKey`, so reuse the same key when
you retry an unchanged request yourself.
