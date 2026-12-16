# 0009 BullMQ 6 Job Schedulers and the `drp` key prefix

Status: Accepted (2026-11-19) · Plan: [2026-11-19-bullmq-v6](../plans/2026-11-19-bullmq-v6.md) · Amends: [0003 Background jobs](0003-jobs.md)

## Context

ADR 0003 registers cron work as BullMQ repeatable jobs. BullMQ 6 removes them: `Queue.add` with
`repeat`, `getRepeatableJobs`, and `removeRepeatable*` are gone, and a v6 scheduler that reads a
legacy repeatable entry in its queue raises "Legacy repeatable job metadata is not supported in
BullMQ v6" (bullmq 6.5.4 `dist/esm/classes/job-scheduler.js:237-238`). The replacement is the Job
Scheduler API (`upsertJobScheduler`, `getJobSchedulers`, `removeJobScheduler`).

DRP has two schedules (session cleanup, activity-log cleanup) and one on-demand job (activity-log
clean). No deployed DRP Redis exists (plan Q1). DRP and ERP-FLAMBOYAN both use the default key
prefix `bull` and both have a queue named `activity-log-cleanup`; on this machine the ERP `act-as`
worktree and DRP development share Redis DB 6 (plan → Discovery → Codebase findings).

```mermaid
flowchart LR
    W["DRP worker (worker.ts)"] -->|"upsertJobScheduler at start"| S1["drp:session-cleanup<br/>scheduler session-cleanup"]
    W -->|"upsertJobScheduler at start"| S2["drp:activity-log-cleanup<br/>scheduler activity-log-cleanup-cron"]
    API["DRP API: POST /api/app/activity-logs/clean"] -->|"add (on demand)"| S2
    ERP["ERP worker (BullMQ 5)"] -->|"repeatable job"| L["bull:activity-log-cleanup<br/>legacy repeat entry"]
    L -.-x|"never read: other prefix"| W
```

## Decision

1. Use `bullmq` 6.6.1, the newest release older than 14 days.
2. Register each schedule with `upsertJobScheduler(<scheduler id>, { pattern, tz }, { name, data, opts })`.
   The scheduler ids are the old job ids (`session-cleanup`, `activity-log-cleanup-cron`); the
   patterns, `tz: "Asia/Jakarta"`, job names, and job options (attempts, backoff, retention) stay
   as they are. An upsert with the same id keeps one scheduler, however often the worker starts.
3. Give every DRP queue and worker the key prefix `drp` from one place in `src/config/queue.ts`,
   next to `bullConnection`. Keys move from `bull:<queue>:*` to `drp:<queue>:*`. ERP entries and
   any legacy DRP entry under `bull:` are never read, so no migration script runs.
4. Add `protocol: 2` to `bullConnection`. BullMQ 6 builds an ioredis client from these options
   through its optional `ioredis` peer, which is the API's ioredis 6 (RESP3 by default). RESP2
   keeps the reply shape of today, as `redisClient` already does.
5. Keep ioredis as the driver. BullMQ uses the Bun Redis client only when a Bun client instance is
   passed; DRP passes plain options (`AGENTS.md`: no `Bun.redis` for queues).
6. Update the job rules to match: J09 in the backend rule catalog, the `backend-jobs` skill
   (`references/schedules.md`), ADR 0003, and `AGENTS.md` name Job Schedulers, not repeatable jobs.

## Consequences

- Old `bull:*` keys of DRP, if any exist on a developer machine, stay unused. They hold no work:
  the schedules are recreated under `drp:`.
- A job that is waiting under `bull:` at the switch is not run. No deployed DRP Redis exists, so
  no production job can be lost (plan Q1).
- Every new queue must take the prefix from `src/config/queue.ts`. A test checks the prefix of
  each DRP queue and worker (plan AC6).

## Revisit when

- DRP gets a deployed environment before this change ships (then: a v5 release with Job
  Schedulers first, plan Q1 option 2).
- BullMQ changes the scheduler API or the legacy check again.
