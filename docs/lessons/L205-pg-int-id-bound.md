# L205 — A path or body id that maps to a Postgres integer column needs a bound check

Date: 2026-12-18 · Area: backend · Source: user · Status: active
Keywords: integer, int4, 2147483647, overflow, 500, number, notification id, pg-int, assertFitsPgInt

## Symptom

The SA finding report (validated 2026-12-18) showed `tickets.number` and `notifications.id` of 2147483648 in a path or body. The value gave 500 INTERNAL_SERVER_ERROR on 23 routes. 2147483647 gave 404.

## Cause

The shared param schemas bound the value from below only. Postgres `integer` holds at most 2147483647, so a larger value failed in the query. Only the ticket search had a local guard.

## Rule

Call assertFitsPgInt on an id for a Postgres integer column; a value above 2147483647 answers 404, never 500.

## Guard

`apps/api/src/test/ticket/ticket.int-range.route.test.ts` (one case per route, at the maximum and above it). The helper is `apps/api/src/lib/pg-int.ts`. No machine rule yet for a new integer id route.

## Evidence

Plan `docs/plans/2026-12-18-int-overflow-500.md`; branch `bugfix/int-overflow-500`. Related: L201 (the same 500 class for NUL).
