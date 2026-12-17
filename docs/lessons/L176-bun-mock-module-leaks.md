# L176 — Bun mock.module and shared singletons leak into later test files

Date: 2026-12-17 · Area: backend · Source: imported from DRP-MWSH L176 (2026-11-19) · Status: active
Keywords: bun test, mock.module, module singleton, afterAll, queue.close, Connection is closed, hang, file order, BullMQ

## Symptom

In DRP, new schedule tests passed alone but failed in a combined `bun test` run. After a first fix, the combined run hung for more than 12 minutes. After the second fix, three tests in another file failed with "Connection is closed".

## Cause

`mock.module` stays active for the later files of the same run, and it patches an already imported module namespace in place. A route test replaced the queue module, so later files got the mock and its test queue name. A fallback through the namespace called the mock getter itself, which hung the run. Two test files also called `close()` on the same lazy queue singleton in `afterAll`. The file that ran second got a closed queue.

## Rule

In a `mock.module` factory, copy the real exports first. Never close a shared module singleton in a test file.

## Guard

`.agents/skills/backend-jobs/references/schedules.md` → "Tests" carries the singleton line. Run the affected test folders together, and in reverse order, before the commit.

## Evidence

DRP-MWSH lesson L176: branch `chore/bullmq-v6`, plan `docs/plans/2026-11-19-bullmq-v6.md` (N2, T7 ledger row). The skill line came to Ticketing with the DRP foundation (2026-12-16); the id stays L176.
