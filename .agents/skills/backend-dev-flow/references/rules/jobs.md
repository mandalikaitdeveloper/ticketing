# Rules J — Background Jobs

Stack: Redis (ioredis) + BullMQ 6, key prefix `BULL_PREFIX` (`ticketing`). Queue names in `src/config/queue.ts`, processors registered
in `src/worker.ts`. How-to: `../../../backend-jobs/SKILL.md`.

## J01 — Jobs run in the worker process

`src/worker.ts` (`bun run worker`; `bun run dev` starts it beside the API) creates every BullMQ
`Worker`. The API process only adds jobs. A slow import or a crash in a processor then never
affects request latency. Both processes use the same services and `src/config/` singletons.

The API creates its `Queue` lazily (`getCleanupQueue()` in `src/queues/activity-log.queue.ts`, `getSessionCleanupQueue()`), so
`import app from "./app.js"` in a test opens no BullMQ socket.

## J02 — Enqueue after the commit; no outbox

Redis and Postgres do not share a transaction:
- enqueue **inside** the transaction → the job can run before the commit, or for data that rolls back;
- enqueue **after** the commit → the process can die between commit and enqueue, and the job is lost.

Ticketing enqueues after the commit and has no transactional outbox. Use these patterns:

| Case | Pattern | Example |
|---|---|---|
| No DB change must stay consistent with the job | Enqueue directly from the service | Import execute (an `enqueue<Feature>Import` function), planning run |
| Best-effort mirror of a DB change | `void enqueue…()` after the write; the enqueue function catches and logs; a recovery path exists | An external mirror: failure table + a resync job (no Ticketing reference yet) |
| A DB change whose job must never be lost | **Open decision.** Ask the user. Options: a Postgres outbox table and relay, or a status row that a Job Scheduler sweeps | — |

Never call `queue.add` inside a `prisma.$transaction` callback (D03).

## J03 — Idempotent processors, deterministic job ids

BullMQ delivers at least once: a worker can crash after the work and before the ack, and a retry
runs the processor again. A processor must give the same result when it runs twice:
- upsert by a natural key (`INSERT … ON CONFLICT DO UPDATE` in a `bulk.upsert.ts` file);
- check the state first (record already gone → return);
- a unique constraint decides, and the violation counts as success.

Give every job a deterministic `jobId`. BullMQ ignores an `add` with an id that already exists:
- import: `jobId = import_id` (a double click on execute creates one job);
- per-record sync: `` `${action}-${slug}` ``;
- singleton job: a fixed id (`"session-cleanup"`, `"planning-run-all"`); before `add`, read the job's state:
  `waiting|active|delayed` → return `already_running` (409); `completed|failed` → `remove()`, then add.

## J04 — Small payloads

```ts
// ❌ a snapshot that is stale by the time the job runs, and a large Redis value
await queue.add("demand-forecast-import", { rows });
// ✅ ids and parameters; the processor reloads the data
await queue.add("demand-forecast-import", { import_id, mode, actorEmail }, { jobId: import_id });
```

Bulk rows of an import stay in the Redis import cache (a Redis cache keyed by import id,
owner-checked, with a TTL; no Ticketing helper yet). Never put secrets, tokens, or file contents in a payload.

## J05 — BullMQ owns the retry

Job options: `attempts: 3`, `backoff: { type: "exponential", delay: 5000 }`,
`removeOnComplete: { age: 3600, count: 100 }` (the status endpoint can still read it),
`removeOnFail: false` for imports (keep the failure for diagnosis), `true` for per-record sync.
Example: `bootstrapSessionCleanup` in `src/modules/auth/cleanup/cleanup.queue.ts`.

- `worker.ts` → `attachWorkerLogging` logs every `failed` event with the job id and attempt.
- A final failure that users must see goes to Postgres: a worker `failed` handler
  records a failure row (for example `<X>SyncFailure`) only when `attemptsMade >= attempts`.
- An error that can never succeed on retry (record not found, payload invalid) may throw BullMQ's
  `UnrecoverableError` to skip the remaining attempts. The repo does not use it yet.
- Long processors set `lockDuration` above the expected step time (imports `60_000`).

## J06 — Thin processors (BSEC005)

```ts
// Example only: Ticketing has no demand-forecast import yet.
export async function processDemandForecastImportJob(job: Job<DemandForecastImportJobPayload>): Promise<DemandForecastImportJobResult> {
    const { import_id, mode, actorEmail } = DemandForecastImportJobPayloadSchema.parse(job.data);   // re-validate
    await job.updateProgress(5);
    // load cache → chunked bulk upsert in $transaction per chunk → progress → result
}
```

The logic lives in service or `bulk.upsert.ts` functions, so it is tested like any service
function (T01). `check:security` fails a `*.worker.ts` that reads `job.data` without
`parse`/`safeParse` of a schema.

## J07 — Queue naming and connections (Q1–Q4)

- Add the name to `QUEUES` in `src/config/queue.ts`: kebab-case `<module>-<job>`
  (`demand-forecast-import`, `planning-run`). The `test-` prefix in `NODE_ENV=test` keeps test jobs
  away from staging and development queues.
- One payload type per queue. The owning feature defines the queue file
  (`<feature>/import/queue/<feature>-import.queue.ts`) and the worker file.
- `*.queue.ts` uses `bullConnection` (Q2) and never imports ioredis (Q1). `src/worker.ts` (Q3) and
  `*.processor.ts` (Q4) never import ioredis.
- Register the worker in `src/worker.ts` with `attachWorkerLogging(QUEUES.X, createXWorker())`.
  A worker that is not registered never runs.

## J08 — Redis for queues

- Ticketing uses one Redis server: BullMQ, the import cache, rate-limit windows, and login counters
  share it, separated by key prefix and `REDIS_DB`.
- Production needs `maxmemory-policy noeviction`: any other policy can delete queue keys under
  memory pressure, and jobs disappear silently. Use AOF persistence so a restart keeps the queue.
  The server config is not in the repo; check it on the server before you rely on a queue.
- Tests use a separate `REDIS_DB` (`.env.test`); `flushRedis()` flushes that index before and
  after the run.

## J09 — Schedules

Cron work is a BullMQ Job Scheduler upserted at worker start (ADR 0009). BullMQ 6 has no
repeatable jobs: `add` with `repeat`, `getRepeatableJobs`, and `removeRepeatable*` are gone.

```ts
// Real code: bootstrapSessionCleanup in src/modules/auth/cleanup/cleanup.queue.ts
await getSessionCleanupQueue().upsertJobScheduler(
    "session-cleanup",                                    // fixed scheduler id
    { pattern: "0 2 * * *", tz: "Asia/Jakarta" },        // 02:00 WIB daily
    { name: "cleanup", data: {}, opts: { attempts: 3, backoff: { type: "exponential", delay: 60_000 } } },
);
```

- The fixed scheduler id makes the schedule exist once, even when several worker processes call
  the bootstrap. An upsert with a new pattern replaces the old one under the same id.
- Always set `tz`. Business times are `Asia/Jakarta`.
- Scheduled processors are idempotent (J03): a restart near a tick can repeat it.

## J10 — User-visible state

BullMQ job state and progress (`job.updateProgress({ synced, total, percent })`) serve the status
endpoints while the job is retained (`removeOnComplete: { age: 3600 }`). State that users need
after that window, or that an audit needs, goes to Postgres: sync failures
(`<X>SyncFailure` models), import results that change master data (the rows themselves), planning run
results. A status endpoint returns 404 when the job is gone; the UI treats that as "expired".
