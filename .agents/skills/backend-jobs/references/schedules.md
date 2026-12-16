# Schedules — Job Schedulers in the Worker (J09)

All timetable work runs as BullMQ Job Schedulers (ADR 0009). The worker process upserts them at
start with a bootstrap function; BullMQ stores the scheduler in Redis and creates one job per tick.
BullMQ 6 has no repeatable jobs, and it raises an error when it reads a legacy repeatable entry in
a queue's `repeat` key.

| Schedule | Queue | Cron (min hour day month weekday), `tz` | Work |
|---|---|---|---|
| `session-cleanup` | `QUEUES.SESSION_CLEANUP` | `0 2 * * *`, Asia/Jakarta | Delete expired sessions in batches (`cleanup.service.ts`) |
| `activity-log-cleanup-cron` | `QUEUES.ACTIVITY_LOG` | `0 3 1 1,7 *`, Asia/Jakarta | Wipe the activity log on 1 January and 1 July (job name `wipe`) |

## Pattern

```ts
// src/modules/auth/cleanup/cleanup.queue.ts
export async function bootstrapSessionCleanup(): Promise<void> {
    await getSessionCleanupQueue().upsertJobScheduler(
        SESSION_CLEANUP_JOB_ID,                               // fixed scheduler id: "session-cleanup"
        { pattern: "0 2 * * *", tz: "Asia/Jakarta" },         // 02:00 WIB every day
        { name: "cleanup", data: {}, opts: { attempts: 3, backoff: { type: "exponential", delay: 60_000 } } },
    );
}

// src/worker.ts
attachWorkerLogging(QUEUES.SESSION_CLEANUP, createSessionCleanupWorker());
bootstrapSessionCleanup().catch((error: unknown) => logger.error("Session cleanup bootstrap failed", { error: … }));
```

Rules for scheduled work:
- A fixed scheduler id makes the schedule exist once, even when several worker processes run the
  bootstrap. An upsert with a new pattern replaces the schedule under the same id. To stop a
  schedule, call `queue.removeJobScheduler(<id>)` in the same change.
- The queue (a lazy getter) uses `prefix: BULL_PREFIX`, like every Ticketing queue.
- Always set `tz`. Business times are `Asia/Jakarta`; write the local time in a comment.
- Idempotent (J03): a restart near a tick can repeat it.
- Batched: each run processes bounded batches, so one run never overlaps the next for long.
- One summary log line per run: counts and duration.
- Bootstrap errors are logged, not fatal: the worker still serves the other queues.

## Retention job (soft-delete tables, D11)

Every NEW soft-delete table has a retention job (user decision 2026-10-20). No table has one yet, and Ticketing has no retention job to copy (No Ticketing reference yet; follow the template);
the existing soft-delete tables are backlog (`backend-database` → `references/soft-delete.md` → Gap).

| Step | Service function | Rows |
|---|---|---|
| Archive | `archiveTrashed<X>(now)` | `deleted_at` older than 90 days, no FK reference → `<table>_archive`, one transaction |
| Purge | `purge<X>Archive(now)` | `<table>_archive.archived_at` older than 365 days → hard delete |

The SQL lives in the owning feature's service (`soft-delete.md` §6). The processor only loops
over batches and logs. A retention job belongs to one feature, so its queue and worker files live
in that feature folder (`queue/`), not in `src/queues/`, which holds shared processors only
(`setup.md`). Register the worker in `src/worker.ts`.

```ts
// src/modules/application/<module>/queue/<table>-retention.worker.ts (processor function)
export const distributionCenterRetentionProcessor = async (job: Pick<Job, "name">): Promise<{ archived: number; purged: number }> => {
    if (job.name !== "retention") throw new Error(`Unknown retention job: ${job.name}`);
    const now = new Date();
    let archived = 0;
    let purged = 0;
    for (let i = 0; i < MAX_BATCHES_PER_RUN; i++) {      // bounded run; batches, not rows (D09)
        const moved = await archiveTrashedDistributionCenters(now);
        archived += moved;
        if (moved < RETENTION_BATCH) break;
    }
    for (let i = 0; i < MAX_BATCHES_PER_RUN; i++) {
        const deleted = await purgeDistributionCenterArchive(now);
        purged += deleted;
        if (deleted < RETENTION_BATCH) break;
    }
    logger.info("Distribution center retention run", { archived, purged });
    if (archived + purged > 0) {
        await logActivityFor("system@system.local", "CLEAN", `Retensi pusat distribusi: ${archived} diarsipkan, ${purged} dihapus permanen`);
    }
    return { archived, purged };
};

export async function bootstrapDistributionCenterRetention(): Promise<void> {
    await getDistributionCenterRetentionQueue().upsertJobScheduler(
        "distribution-center-retention-cron",
        { pattern: "30 2 * * *", tz: "Asia/Jakarta" },        // 02:30 WIB every day
        { name: "retention", data: {} },
    );
}
```

Rules:
- One queue per module in `QUEUES` (`<module>-retention`, J07), registered with `attachWorkerLogging` and a
  bootstrap call in `src/worker.ts`, as `QUEUES.SESSION_CLEANUP` is (`src/worker.ts`).
- Run at night, outside working hours. Each batch is its own transaction, so a run never holds a
  long lock.
- Idempotent: a repeated tick finds no old rows and moves nothing (J03).
- A batch that fails on a `Restrict` FK rolls back alone. Let the job fail and retry on the next tick.
- Write the activity log entry as `system@system.local` with action `CLEAN`
  (`src/queues/activity-log.processor.ts:27-31`).
- Test the service functions against the test database (`soft-delete.md` §5). The processor test
  passes a fake job `{ name: "retention" }`.

## Manual triggers

A user-triggered variant of a scheduled job (activity-log clean with a filter) is a normal job
with its own name on the same queue, a Redis lock with a token (`acquireCleanLock(token)` /
`releaseCleanLock(token)` with a compare-and-delete Lua script), and a lock refresh while it runs.
Release the lock in the worker's `completed` and `failed` handlers.

## Tests

- The processor function gets a test with a fake job (`{ id, name, data }`) against the test
  database (`src/test/activity-log/`).
- The bootstrap is tested against the test Redis index: call it twice, then check
  `queue.getJobSchedulers()` for one scheduler with its pattern, `tz`, and template
  (`src/test/auth/cleanup/cleanup.queue.test.ts`, `src/test/queues/job-schedule.test.ts`).
- Do not close a shared queue singleton in a test file (L176).
