# Rules T — Tests

How-to details (helpers, fixtures, commands) live in the `backend-testing` skill. Scope and
bounded verification: `docs/conventions/testing-policy.md`.

## T01 — Service coverage

For each exported service function, write tests for:
- the success path, asserting the returned DTO (`Response<F>Schema.safeParse(res).success`) and
  the persisted state;
- every business error the function can throw, asserting the class or the status and code:
  `rejects.toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" })`;
- the change row for documents with history (S02).

## T02 — Route coverage

For each endpoint, at least:
- one success request through `app.request()` asserting `res.status` explicitly (never only
  `body.status === "success"`) and the response shape;
- no token → 401;
- a token without the permission **and** `is_system: false` → 403. A system token bypasses
  `requirePerm`, so it can never prove a 403. An authenticated-only route (S01 exception) checks no
  permission. It has the 401 test and an own-session scope test (another person's data → 404), and no 403 test.
  An SSO protocol route (S01 exception) tests the failure path of its credential, and has no 403 test;
- one validation or business error asserting the status (422 from `validate`, or the module's code).

## T03 — Bug fix starts red

Write a test that reproduces the bug and watch it fail for the right reason. Then fix.
A test that was never red does not prove the fix.

## T04 — Real database and Redis

`bunfig.toml` preloads `src/test/preload.ts`. It refuses to run unless `NODE_ENV=test`, the
database name contains `_test`, and `REDIS_DB` differs from development
(`src/test/test-environment.ts`). It runs `resetDatabase()` and `flushRedis()` before and after
the run. SQL, constraints, locks, and transactions are tested for real. Mocking Prisma tests the
mock.

- Never `mock.module` on `config/prisma.js`. `mock.module` replaces the module for the whole
  `bun test` process and breaks later files.
- `spyOn` is for external IO only (a storage client, a Google client), scoped to
  the file that needs it (`backend-testing` → `references/external-io.md`).
- Import-pipeline service tests may `spyOn` the queue and Redis boundary in the test file
  (for example `<feature>ImportQueue.add`, `redisClient.set`) when the test is about the pipeline
  logic. Never Prisma. No Ticketing import test exists yet; follow the template. For the queue lock
  pattern, see `src/test/activity-log/cleanup-lock.test.ts`.

## T05 — Never game the gate

Do not use `test.skip`, `test.only`, `test.todo`, delete or weaken assertions, add `ARCH_ONLY=1`
to a test that needs the database, or relax a convention rule to get green. If a test is wrong,
fix the test and explain why in the commit message.

## T06 — Readable, independent tests

- Name: behavior sentence (`"the same key with a different payload returns 409 IDEMPOTENCY_CONFLICT"`).
- Arrange / act / assert, separated by blank lines.
- Assert the specific error: `rejects.toMatchObject({ statusCode: 404 })` or
  `rejects.toThrow(BadRequestError)`, not only `rejects.toThrow()`.
- Create the data a test needs inside the test, with a unique prefix (`Ticketing-TEST-PLAN`), and clean
  up by that prefix in `beforeEach`/`afterEach`. Never a blanket `deleteMany()` on a shared table
  in a new test.
- No dependence on file order, wall-clock time, or row order without `orderBy`.
- The suite runs serially (`--serial`). Do not rely on parallel test files.

## Integrity tests (T07–T12)

T01–T06 prove that one request does the right thing. T07–T11 prove that the wrong request, the
repeated request, and the parallel request cannot cheat.

## T07 — Concurrency tests

**Why.** A race is invisible in a sequential test. Two planners who allocate the last unit at the same
moment pass every single-request test and still over-allocate.

**Pattern A — parallel calls.**

```ts
// Example only: Ticketing has no stock-position module yet.
test("race condition: 2 parallel IN adjusts don't lose an update", async () => {
    await stockPositionService.adjust({ ...base, quantity: 10, idempotency_key: crypto.randomUUID() }, ACTOR_USER);

    await Promise.all([
        stockPositionService.adjust({ ...base, quantity: 5, idempotency_key: crypto.randomUUID() }, ACTOR_USER),
        stockPositionService.adjust({ ...base, quantity: 5, idempotency_key: crypto.randomUUID() }, ACTOR_USER),
    ]);

    expect(await onHandOf(ids.distributionCenter, ids.sku)).toBe(20);
});
```

Use N ≥ 10 calls for money and stock paths when the pool allows it (the `pg` pool defaults to
10 connections; a call that holds one connection and waits for a second deadlocks at high N).
Assert the invariant from the database: final quantity, row counts, change rows. Assert the error
of every failed call (`Promise.allSettled` + `toMatchObject`).

**Pattern B — deterministic race.** Parallel calls can finish in order by luck. Hold the row lock
in a test transaction, start the calls, wait until they block, then release:

```ts
const holder = await holdRowLock(planId);                       // tx: SELECT … FOR UPDATE, then wait
const calls = Promise.allSettled([callA(), callB()]);
await waitUntil(async () => (await lockWaiters()) >= 2);       // pg_stat_activity wait_event_type = 'Lock'
await holder.release();
const results = await calls;
```

No Ticketing reference yet; follow the template (`holdRowLock` and `lockWaiters` are example helpers).
Typical cases: last unit of stock, approve or cancel twice, two documents that get the same number.

## T08 — Idempotency tests

**Why.** S11 only helps if a retry really returns the first result and creates nothing.

```ts
test("the same key with a different payload returns 409 IDEMPOTENCY_CONFLICT", async () => {
    const request = payload();
    await stockPositionService.adjust(request, IDEM_ACTOR);

    await expect(stockPositionService.adjust({ ...request, quantity: 6 }, IDEM_ACTOR))
        .rejects.toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
    expect(await onHandOf(ids.distributionCenter, ids.sku)).toBe(5);
});

test("concurrent identical requests post once; keys are scoped per actor", async () => {
    const request = payload();
    const results = await Promise.all([stockPositionService.adjust(request, IDEM_ACTOR), stockPositionService.adjust({ ...request }, IDEM_ACTOR)]);

    expect(results.filter((r) => !r.replayed)).toHaveLength(1);
    expect((await stockPositionService.adjust(request, OTHER_ACTOR)).replayed).toBe(false);
});
```

Also write the plain replay: same key and payload twice → equal response, `replayed: true`, one
change row. Count every side effect: the document, change rows, quantities, attachments.

## T09 — Statement count (N+1 guard)

**Why.** An N+1 hides behind a helper (`await loadOwner(row)` inside `map`). A page of 20 rows runs
21 queries.

Ticketing has no statement-count helper yet: `src/config/prisma.ts` does not expose a query event or
the `pg` pool to tests. Until one exists, the guard is review: check every list and detail
function for `await` inside a loop (D09), and run `EXPLAIN ANALYZE` on new queries. Record
"T09 helper missing" as a gap in the plan when a list or detail function changes.

## T10 — Tenant isolation: not applicable

Ticketing has no tenant (S09). Test scope rules instead: another user's import preview → 404, a
self-service route ignores a foreign id, an actor cannot decide their own document (S05, S14).

## T11 — Abuse-case tests

**Why.** The abuse cases in the module README are the fraud paths someone thought of during
design. Without a test, each one is only a promise.

**Pattern.** One test per row of `docs/modules/<module>/README.md` → Abuse cases. The test name
says the abuse and the expected refusal.

| Abuse case (README row) | Test name |
|---|---|
| Client sends `status` or `created_by` | `"create ignores a client status and stores DRAFT"` (S10) |
| Quantity `0` or `-5` | `"rejects a zero or negative quantity with 422"` (S12) |
| Allocation above the available quantity | `"allocation above the available quantity returns STOCK_INSUFFICIENT and leaves the quantity unchanged"` (S12) |
| Edit or delete a released document | `"a released plan cannot be changed; cancel or reversal is the only path"` (S13) |
| Creator approves own document | `"the creator cannot approve their own plan"` (S14) |
| Retry with the same key and another payload | `"the same key with a different payload returns 409 IDEMPOTENCY_CONFLICT"` (S11) |
| CSV cell `=HYPERLINK(...)` | `"report CSV prefixes formula cells with a quote"` (S18) |

A new abuse case found in a review goes into the README table first, then into a test.

## T12 — Load tests

The repo has no k6 runner. `src/test/conventions/k6-fixture-safety.test.ts` asserts that no
`test:k6:*` script exists in `apps/api/package.json`. A load test is never part of the gate.
Before any load test, ask exactly: `Perlu menjalankan K6 untuk scope ini? (yes/no)`. Run only
after an explicit `yes` and a confirmed target environment, auth, VUs, duration, thresholds, and
data-safety boundary. Never target production. Otherwise record `K6: skipped — not requested`.
