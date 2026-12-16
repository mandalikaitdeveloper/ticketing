# Jobs After a DB Change — No Outbox Yet (J02)

**Status: Ticketing has no transactional outbox.** This file states what the code does today, the risk,
and the decision a new feature must ask for.

## The problem

Redis and Postgres do not share a transaction:
- enqueue **inside** the `$transaction` callback → the job can run before the commit, or for data
  that rolls back;
- enqueue **after** the commit → the process can die between the commit and the enqueue, and the
  job is lost with no record that it was needed.

## What Ticketing does today

The code samples use the example name `distribution-center` (UI: "Pusat Distribusi"). Ticketing has no such module yet.

| Pattern | Where | Why it is acceptable |
|---|---|---|
| Enqueue with no DB change | Activity-log clean (real). A `demand-forecast` import execute and a `planning-run` follow the same rule (no module yet) | The job is the only effect; the user retries if the enqueue fails (the request fails) |
| `void enqueue…()` after the write, errors caught and logged inside the enqueue function | Sheet sync on create, update, delete (pattern only; No Ticketing reference yet; follow the template) | The sheet is a best-effort mirror. Final failures go to `<X>SheetSyncFailure`; `resync-failed` and `resync-all` repair it (`sheet-sync.md`) |
| Enqueue at the end of a worker | Import worker → `enqueue<X>SheetResyncAll()` (pattern only; No Ticketing reference yet; follow the template) | Same mirror recovery |

```ts
const row = await prisma.distributionCenter.create({ data: { ... } });
void enqueueDistributionCenterSheetSync({ action: "upsert", distributionCenterId: row.id, code: row.code });   // after the write
return mapResponse(row);
```

```ts
export async function enqueueDistributionCenterSheetSync(payload: DistributionCenterSheetRecordSyncJobDTO): Promise<void> {
    if (!env.DISTRIBUTION_CENTER_SHEET_SYNC_ENABLED) return;                     // kill switch
    try {
        await getQueue().add("sync", payload, { jobId: `${payload.action}-${payload.code}`, attempts: 3, backoff: { type: "exponential", delay: 5000 }, removeOnComplete: true, removeOnFail: true });
    } catch (err) {
        logger.error("Distribution center sheet: enqueue failed", { error: err instanceof Error ? err.message : String(err), payload });
    }
}
```

## Open decision: a job that must never be lost

When a feature needs "change data + run a job" with no loss and no recovery screen (an email that
must go out, a downstream posting), stop and ask the user. Do not choose silently. Options:

1. **Postgres outbox table + relay.** Insert an outbox row in the same `$transaction` as the
   change; a Job Scheduler reads pending rows with `FOR UPDATE SKIP LOCKED`, enqueues with
   `jobId = outbox id`, and marks them sent. At-least-once; processors stay idempotent (J03).
2. **Status row + sweeper.** The change sets a status (`PENDING_SYNC`) in the same transaction;
   a Job Scheduler sweeps rows in that status and processes them.
3. **Best effort + recovery screen.** Keep the sheet-sync pattern and add a failure table and a
   resync action.

Record the choice in `docs/architecture/` and the module docs before implementation.
