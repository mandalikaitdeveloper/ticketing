# L164 — Copy the wire type of a known field from the existing schemas

Date: 2026-12-16 · Area: backend · Source: review · Status: active
Keywords: contract, schema, number, type, ticket number, shared, lock, worker

## Symptom

The S12 contract lock (`feat(contract): ticket-dashboard-cards contract lock`, first commit `a32fdb4`) typed the late-row `number` as `z.string()`, and its test used the sample `"TKT-2027-0001"`. All its gates were green. The ARC holder found it when reading the schema before the hand-off.

## Cause

The worker brief listed the field names of `api.md` and not their types. `api.md` names fields only (module-documentation rule: no Zod fields). The worker guessed a string from the display form `TKT-<number>`. Every other ticket schema types `number` as `z.number().int().positive()` (`packages/shared/src/ticket/ticket.schema.ts`, `work/work.schema.ts`).

## Rule

Before a contract schema types a field that another schema carries, copy that schema's type.

## Guard

Contract-lock briefs name the existing schema of each reused field. The ARC holder reads the new schema file before the hand-off. Each new answer schema test parses one sample row built with the types of the existing schemas. Fixed in the amended lock commit `0834487` with a failing case first.

## Evidence

Plan `docs/plans/2026-12-16-ticket-dashboard-cards.md` (T4 ledger row); test `late item number` in `packages/shared/src/ticket/dashboard/dashboard.schema.test.ts`.
