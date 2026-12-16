# A Job Inside a Feature — `queue/<feature>-<job>.{queue,worker}.ts`

Example: the `demand-forecast` import (`src/modules/application/demand-forecast/import/`). Ticketing has no
such module yet: No Ticketing reference yet; follow the template. The same shape serves any feature job.
For a real queue, worker, and lock in Ticketing, read `src/queues/activity-log.queue.ts` and
`src/modules/auth/cleanup/cleanup.{queue,worker}.ts`.

```
demand-forecast/import/
├─ import.schema.ts                       # re-export of @ticketing/shared + BE-internal sanitizers
├─ import.service.ts                      # preview, getPreview, execute (lock + enqueue), getStatus
├─ import.controller.ts, import.route.ts
├─ queue/demand-forecast-import.queue.ts # Queue + enqueueDemandForecastImport()
├─ queue/demand-forecast-import.worker.ts # processDemandForecastImportJob() + createDemandForecastImportWorker()
└─ bulk/bulk.upsert.ts                    # bulkUpsertDemandForecasts(tx, chunk, mode), chunkArray()
```

## 1. Payload schema

```ts
// @ticketing/shared/demand-forecast/import/import.schema.ts (or BE-internal in the BE schema file)
export const DemandForecastImportJobPayloadSchema = z.object({
  import_id: z.string().uuid(),
  mode: z.enum(["skip", "update"]),
  actorEmail: z.string().email(),
});
export type DemandForecastImportJobPayloadDTO = z.infer<typeof DemandForecastImportJobPayloadSchema>;
```

Ids, mode, and the actor email only (J04). The rows stay in the Redis import cache.

## 2. Queue file

```ts
import { Queue } from "bullmq";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../../../config/queue.js";

export const demandForecastImportQueue = new Queue<DemandForecastImportJobPayload>(QUEUES.DEMAND_FORECAST_IMPORT, { connection: bullConnection, prefix: BULL_PREFIX });

export const enqueueDemandForecastImport = async (importId: string, mode: ImportMode, actorEmail: string): Promise<void> => {
    await demandForecastImportQueue.add("demand-forecast-import", { import_id: importId, mode, actorEmail }, {
        jobId: importId,                                    // a double click creates one job (J03)
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: { age: 3600, count: 100 },        // the status endpoint can read it for 1 hour
        removeOnFail: false,                                // keep the failure for diagnosis
    });
};
```

When the API imports the queue module on a hot path, use a lazy getter instead of a top-level
`new Queue` (`getCleanupQueue()` in `src/queues/activity-log.queue.ts`), so importing `app` opens no connection.

## 3. Worker file

```ts
export async function processDemandForecastImportJob(job: Job<DemandForecastImportJobPayload>): Promise<DemandForecastImportJobResult> {
    const { import_id, mode, actorEmail } = DemandForecastImportJobPayloadSchema.parse(job.data);   // J06, BSEC005
    await job.updateProgress(5);
    const cache = await ImportCacheService.get<CachedPreview>(PREFIX, import_id, actorEmail);
    if (!cache) throw new Error("Cache tidak ditemukan — sesi import mungkin sudah kadaluarsa");
    // ... dedupe, resolve SKU and distribution center codes in batches (no per-row query, D09)
    for (const [i, chunk] of chunkArray(bulkRows, 500).entries()) {
        await prisma.$transaction((tx) => bulkUpsertDemandForecasts(tx, chunk, mode, false), { maxWait: 60_000, timeout: 120_000 });
        await job.updateProgress(35 + Math.floor(((i + 1) / chunks.length) * 55));
    }
    await ImportCacheService.remove(PREFIX, import_id);
    await redisClient.del(`${PREFIX}:lock:${import_id}`);    // release the execute lock on success
    return { import_id, total: cache.total, ...counters };
}

export const createDemandForecastImportWorker = () => {
    const worker = new Worker<DemandForecastImportJobPayload, DemandForecastImportJobResult>(
        QUEUES.DEMAND_FORECAST_IMPORT,
        async (job) => processDemandForecastImportJob(job),
        { connection: bullConnection, prefix: BULL_PREFIX, concurrency: 1, lockDuration: 60_000 },
    );
    worker.on("failed", async (job) => {
        if (!job) return;
        await redisClient.del(`${PREFIX}:lock:${job.data.import_id}`).catch((e: unknown) => logger.error("…", { error: … }));
    });
    return worker;
};
```

- Export the process function separately, so tests call it with a minimal job object.
- `concurrency: 1` for imports: one import at a time protects the pool and keeps row order.
- `lockDuration` above the longest step, or BullMQ treats the job as stalled and runs it again.

## 4. Register

```ts
// src/worker.ts
attachWorkerLogging(QUEUES.DEMAND_FORECAST_IMPORT, createDemandForecastImportWorker());
```

## 5. Enqueue

From a service function, never from a controller (A04):
- no DB change must match the job → enqueue directly (import execute, `planning-run`);
- after a DB change, best effort → `void enqueue…()` after the write, with a recovery path
  (`sheet-sync` skill);
- after a DB change, must not be lost → open decision (`outbox.md`).

Another feature that needs this job calls a function of the owning feature through a shared
`src/lib/` primitive or its own route; it never builds the payload itself (A02, J07).

## 6. Status endpoint

```ts
export const getStatus = async (importId: string, requesterEmail: string): Promise<ResponseDemandForecastImportStatusDTO> => {
    const job = await demandForecastImportQueue.getJob(importId);
    if (!job || job.data.actorEmail !== requesterEmail) throw new NotFoundError("Job import tidak ditemukan");   // owner check (S05)
    const state = (await job.getState()) as ImportJobState;
    return { import_id: importId, state, progress: Number(job.progress ?? 0), ...(job.returnvalue && { result: job.returnvalue }), ...(job.failedReason && { failedReason: job.failedReason }) };
};
```

Narrow `job.returnvalue` and `job.progress` with the result schema before you return them (G02).

## 7. Tests

- The service and bulk functions get normal tests against the test database (T01, J03: running
  the same chunk twice gives the same rows).
- The process function gets a test with a fake job object (`{ data, updateProgress }`) and a
  seeded cache; assert the rows, the progress calls, and the lock release.
- Execute: lock conflict → 409, missing cache → 400, two parallel executes → one job.
- Status: unknown id → 404, another user's job → 404.
- Run the worker locally once (`backend-jobs` step 9).
