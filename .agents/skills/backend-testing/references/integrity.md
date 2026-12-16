# Integrity Tests — Races, Idempotency, N+1, Scope, Abuse Cases, Workers

T01–T06 prove that one request does the right thing. These tests prove that the wrong request,
the repeated request, and the parallel request cannot cheat (T07–T11). Write them at the service
level against the real test database; add a route-level twin when the middleware matters.

## Service level and route level

| Test | Service level | Route level |
|---|---|---|
| Race (T07) | `Promise.all` / held-lock race on the service function | Two parallel `app.request` calls when the race spans middleware |
| Idempotency (T08) | Same key twice, other payload, parallel | 200 on replay versus 201 on first, one activity-log row |
| Scope (T10 → S05) | Another actor → `NotFoundError` | Another user's token → 404 |
| Abuse cases (T11) | The refusal and the unchanged state | The status and code |

## Race — Pattern A: parallel calls (T07)

```ts
// Example only: Ticketing has no stock-position module yet (docs/product-context.md → Implementation Status).
test("race condition: 2 parallel IN adjusts don't lose an update", async () => {
    await stockPositionService.adjust({ sku_slug, distribution_center_slug, mode: "IN", quantity: 10, reason: "Seed", idempotency_key: crypto.randomUUID() }, ACTOR_USER);

    await Promise.all([
        stockPositionService.adjust({ sku_slug, distribution_center_slug, mode: "IN", quantity: 5, reason: "A", idempotency_key: crypto.randomUUID() }, ACTOR_USER),
        stockPositionService.adjust({ sku_slug, distribution_center_slug, mode: "IN", quantity: 5, reason: "B", idempotency_key: crypto.randomUUID() }, ACTOR_USER),
    ]);

    const position = await prisma.stockPosition.findUnique({ where: { sku_id_distribution_center_id: { sku_id, distribution_center_id } } });
    expect(position!.on_hand_quantity).toBe(20);       // whole-unit quantity is Int
});
```

For "exactly one wins" cases use `Promise.allSettled` and assert both sides:

```ts
const results = await Promise.allSettled(Array.from({ length: 10 }, () => service.approve(slug, input(), actor)));
expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
for (const r of results) if (r.status === "rejected") expect(r.reason).toMatchObject({ statusCode: 409 });
```

- N ≥ 10 for stock and money paths; the `pg` pool defaults to 10 connections. A function that
  holds one connection and waits for a second can deadlock the test at high N: fix the function.
- Assert the database: final quantity, row counts, change rows.

## Race — Pattern B: deterministic held-lock race (T07)

Observe lock owners through `pg_locks`; scope assertions to the blocked session and database (L153).

Parallel calls can finish in order by luck. Hold the row lock in a test transaction, start the
calls, wait until Postgres shows them waiting, then release. Prove the test by removing the guard
once: it must fail (L036, L009). Start a Prisma query with `.then()` before you wait for its lock:
a stored PrismaPromise never reaches the database (L042). No Ticketing reference yet; follow
the template.

```ts
async function lockWaiters(): Promise<number> {
    const [row] = await prisma.$queryRaw<Array<{ waiting: number }>>`
        SELECT COUNT(*)::int AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    return row?.waiting ?? 0;
}

async function waitUntil(done: () => Promise<boolean>): Promise<void> {
    for (let attempt = 0; attempt < 250; attempt += 1) {
        if (await done()) return;
        await Bun.sleep(20);
    }
    throw new Error("race setup timed out");
}

async function holdPlanLock(planId: string): Promise<{ release: () => Promise<void> }> {
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    let taken!: () => void;
    const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
    const holder = prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM replenishment_plans WHERE id = ${planId} FOR UPDATE`;
        taken();
        await released;
    }, { timeout: 20_000 });
    await lockTaken;
    return { release: async () => { release(); await holder; } };
}

test("an approve and a concurrent cancel never both commit", async () => {
    const holder = await holdPlanLock(planId);
    const calls = Promise.allSettled([callA(), callB()]);
    await waitUntil(async () => (await lockWaiters()) >= 2);
    await holder.release();
    const results = await calls;
    // assert exactly the allowed outcome and the final state
});
```

Copy these helpers into the test file that needs them (there is no shared helper module yet).
Typical cases: last unit of stock, approve or cancel twice, two documents that get the same
number, an approve and a cancel of the same plan.

## Idempotency (T08)

```ts
const payload = () => ({ sku_slug, distribution_center_slug, mode: "IN" as const, quantity: 5, reason: "Idem", idempotency_key: KEY });

test("an identical retry replays the first result and posts once", async () => {
    const first = await stockPositionService.adjust(payload(), IDEM_ACTOR);
    const second = await stockPositionService.adjust(payload(), IDEM_ACTOR);

    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(await onHandOf(distributionCenterId, skuId)).toBe(5);
});

test("the same key with a different payload returns 409 IDEMPOTENCY_CONFLICT", async () => {
    await stockPositionService.adjust(payload(), IDEM_ACTOR);

    await expect(stockPositionService.adjust({ ...payload(), quantity: 6 }, IDEM_ACTOR))
        .rejects.toMatchObject({ statusCode: 409, code: "IDEMPOTENCY_CONFLICT" });
    expect(await onHandOf(distributionCenterId, skuId)).toBe(5);
});

test("concurrent identical requests post once; keys are scoped per actor", async () => {
    const results = await Promise.all([stockPositionService.adjust(payload(), IDEM_ACTOR), stockPositionService.adjust(payload(), IDEM_ACTOR)]);

    expect(results.filter((r) => !r.replayed)).toHaveLength(1);
    expect((await stockPositionService.adjust(payload(), OTHER_ACTOR)).replayed).toBe(false);
});
```

Count every side effect: the document, quantities, attachments, change rows. At the route
level, the replay returns 200 (not 201) and writes no second activity-log row.

## Statement count (T09) — gap

Ticketing has no statement-count helper: `src/config/prisma.ts` exposes neither a query event nor the
`pg` pool. Until a helper exists:
- review every list and detail function for `await` in a loop (D09);
- run `EXPLAIN ANALYZE` on new queries (`backend-database` → `references/performance.md`);
- write "T09 helper missing" in the plan's gaps when a list or detail function changes.
Building the helper (for example a Prisma client extension used only by tests) is its own task;
ask the user first.

## Scope (T10 → S05)

Ticketing has no tenant (S09). Test the owner and self rules instead:

```ts
test("another user cannot read an import preview", async () => {
    const { import_id } = await importService.preview(csvBuffer, "owner@test.local");

    await expect(importService.getPreview(import_id, "intruder@test.local")).rejects.toMatchObject({ statusCode: 404 });
});
```

Also: a self-service route ignores a foreign id; an actor cannot approve their own document
(S14); an actor cannot grant a permission they do not hold.

## Abuse cases (T11)

One test per row of `docs/modules/<module>/README.md` → Abuse cases. The test name says the abuse
and the refusal. Assert that the state did not change, not only the error.

### Client-computed field is ignored (S10)

```ts
test("create ignores a client status and stores DRAFT", async () => {
    const res = await app.request("/api/app/replenishment-plans", { method: "POST", headers: json(token), body: JSON.stringify({ ...draft, status: "APPROVED" }) });

    expect(res.status).toBe(201);
    const body = (await res.json()) as { data: { status: string } };
    expect(body.data.status).toBe("DRAFT");
});
```

### Zero or negative quantity (S12)

```ts
test("rejects a zero or negative quantity with 422", async () => {
    for (const quantity of [0, -5]) {
        const res = await app.request(url, { method: "POST", headers: json(token), body: JSON.stringify({ ...body, quantity }) });
        expect(res.status).toBe(422);
    }
    expect(await onHandOf(distributionCenterId, skuId)).toBe(before);
});
```

### Allocation above the available quantity (S12)

```ts
await expect(service.allocate({ ...input, quantity: available + 1 }, actor)).rejects.toMatchObject({ code: "STOCK_INSUFFICIENT" });
expect(await onHandOf(distributionCenterId, skuId)).toBe(available);
```

### Posted record cannot change (S13)

No route updates or deletes a posted document (review the route file). The only path is a
reversal or cancel: cancel once → success; cancel again → 409 `REPLENISHMENT_PLAN_CANCELLED`; the allocated
quantity returns to its earlier value exactly once.

### Self-decision (S14)

```ts
await expect(planService.approve(slug, decision, creatorActor)).rejects.toMatchObject({ statusCode: 400, code: "REPLENISHMENT_APPROVAL_ACTOR_INVALID" });
```

### CSV formula (S18)

```ts
test("report CSV prefixes formula cells with a quote", async () => {
    await createDistributionCenter({ name: "=HYPERLINK(\"http://evil\",\"x\")" });
    const csv = (await distributionCenterService.reportCsv({ scope: "ALL" })).toString("utf8");
    expect(csv).toContain("'=HYPERLINK");
});
```

## Jobs

- Test the exported process function with a fake job: `{ id, name, data, updateProgress: mock(async () => {}) }`.
- Assert the database result, the progress calls, the lock release, and that a second run with the
  same input gives the same rows (J03).
- An invalid payload throws before any write (J06).
- References: `src/test/activity-log/processor.test.ts`, `src/test/auth/cleanup/cleanup.worker.test.ts`.

## Error mapping without HTTP

A pure mapping (Prisma error → `AppError`) gets a unit test with a constructed error object:

```ts
const err = Object.assign(new Error("Unique constraint failed"), { code: "P2002", meta: { target: ["code"] } });
expect(isPrismaUniqueErrorOn(err, "code")).toBe(true);
```
