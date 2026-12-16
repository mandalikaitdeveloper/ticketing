# Setup — Redis, `QUEUES`, Worker Process, Registration

## Dependencies

`bullmq` and `ioredis` in `apps/api/package.json`. ioredis is required: BullMQ needs an
ioredis-compatible connection, and `Bun.redis` does not provide it (`src/config/redis.ts`).

## Redis (J08)

Local development uses the host Redis (no Docker), with `REDIS_HOST`, `REDIS_PORT`,
`REDIS_PASSWORD`, `REDIS_DB` from `apps/api/.env`. Tests use another `REDIS_DB` from
`apps/api/.env.test`; `flushRedis()` flushes that index before and after the run.

One Redis server holds BullMQ queues, the import cache, Redis locks, rate-limit windows, and
login counters. Production therefore needs:

```conf
maxmemory-policy noeviction
appendonly yes
appendfsync everysec
```

The production Redis config is not in the repo. Check it on the server before you rely on a queue.

## `src/config/queue.ts`

```ts
export const bullConnection = {
  host: env.REDIS_HOST, port: env.REDIS_PORT, password: env.REDIS_PASSWORD || undefined, db: env.REDIS_DB,
  protocol: 2,                     // ioredis 6 defaults to RESP3; keep RESP2 (ADR 0009)
} satisfies RedisOptions;          // BullMQ 6 has its own connection type; `satisfies` fits both

export const BULL_PREFIX = "ticketing";  // keys `ticketing:<queue>:*`, apart from ERP queues under `bull:`

const prefix = env.NODE_ENV === "test" ? "test-" : "";

export const QUEUES = {
  ACTIVITY_LOG:    `${prefix}activity-log-cleanup`,
  SESSION_CLEANUP: `${prefix}session-cleanup`,
  // ... one entry per queue, for example DEMAND_FORECAST_IMPORT and PLANNING_RUN (no module yet)
} as const;
```

- `bullConnection` is a plain options object. Each `Queue` and `Worker` opens its own connection from it.
- Every `Queue` and `Worker` passes `prefix: BULL_PREFIX` (ADR 0009). A test checks the prefix of
  each Ticketing queue and worker (`src/test/queues/job-schedule.test.ts`).
- Every queue name goes through `QUEUES`, so tests never touch development queues.

## Architecture tests (J07)

`src/test/arch/queue.arch.test.ts`:
- Q1: a `*.queue.ts` file does not import ioredis.
- Q2: a `*.queue.ts` file references `bullConnection`.
- Q3: `src/worker.ts` does not import ioredis.
- Q4: a `*.processor.ts` file does not import ioredis.

A processor that needs Redis (a lock release) uses `redisClient` from `src/config/redis.ts`.

## `src/worker.ts` — the worker process

```ts
const workers: Worker[] = [];

function attachWorkerLogging(name: string, worker: Worker) {
  worker.on("error", (err) => logger.error(`Worker error on queue '${name}'`, { error: err.message, stack: err.stack }));
  worker.on("failed", (job, err) => logger.error(`Job failed on queue '${name}'`, { jobId: job?.id, jobName: job?.name, attemptsMade: job?.attemptsMade, error: err.message }));
  workers.push(worker);
}

attachWorkerLogging(ACTIVITY_LOG_QUEUE, createActivityLogWorker());          // shared processor factory
attachWorkerLogging(QUEUES.SESSION_CLEANUP, createSessionCleanupWorker());  // feature worker factory
// ... one line per queue

bootstrapActivityLogCleanup().catch((error: unknown) => logger.error("Activity log cleanup bootstrap failed", { error: … }));

const shutdown = async () => {
  await Promise.all(workers.map((w) => w.close()));   // waits for the active job
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
```

- A worker that is not registered here never runs. Registration is the last step of every new job.
- Shared processors that belong to no feature live in `src/queues/` (`activity-log.processor.ts`).

## Running

| Command | Runs |
|---|---|
| `bun run --cwd apps/api dev` | API and worker with `--hot` (also through root `bun run dev`) |
| `bun run --cwd apps/api worker` | Worker only (production command) |
| `bun run --cwd apps/api worker:dev` | Worker only with `--hot` |

Deploy the API (`bun run start`) and the worker (`bun run worker`) as two processes from the same
build. Never run processors inside the API process (J01).

## Tests and the worker

Route and service tests import `app` and services, never `src/worker.ts`. Queues used by the API
are created lazily, so importing `app` opens no BullMQ connection. Processors are tested by
calling the exported process function with a minimal job object (`backend-testing` →
`references/integrity.md` → Jobs).
