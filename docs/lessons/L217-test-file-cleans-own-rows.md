# L217 — A test file deletes every row it creates

Date: 2026-12-20 · Area: backend · Source: verify · Status: active
Keywords: beforeAll, afterAll, cleanup, leak, serial, createSessionToken

## Symptom

SOP Gate run 50669873705 on `dev`: 7 `listAssignmentQueue` tests failed with extra rows (`Expected: 3`, `Received: 10`). Promote skipped, so a fix did not reach staging.

## Cause

`ticket-assignees.route.test.ts` created departments, persons, tickets, and a helper in `beforeAll`, and SSO sessions through `request()` in each test, with no `afterAll`. The serial run resets the database only at its start and end, so a later file counted the rows.

## Rule

Give every test file that writes rows in beforeAll an afterAll that deletes them, sessions included.

## Guard

None yet. Fold candidate: one line in `backend-testing` next to L207. The CI `backend-integration` job catches a leak only when a later file counts the rows.

## Evidence

`7af75187`, `0d54d735`; `docs/plans/2026-12-21-ci-red-assignee-tests.md`. PR #200 fixed the rows first; this branch adds the sessions.
