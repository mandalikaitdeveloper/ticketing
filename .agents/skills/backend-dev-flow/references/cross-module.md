# Cross-Feature Work — Shared Primitives, Shared Transactions, Side Effects

Rules: A02 (no cross-feature service import, arch S1), A03 (acyclic), A08 (lib is
business-agnostic), D03 (transactions).

## The boundary

A top-level feature is the first folder under `src/modules/application/` (`activity-log`,
`integration-client`, `me`, …). A service must not import a file of another top-level feature.
Sub-features inside one top-level feature may import each other.

| Need | Mechanism |
|---|---|
| Two features apply the same domain primitive (a guarded stock-position update, a code builder for a distribution center) | A function in `src/lib/` that takes plain values and a `Prisma.TransactionClient` (for example `postStockPositionChanges`, `buildDistributionCenterCode`; no Ticketing primitive of this kind yet) |
| Two sub-features of one feature share helpers | `internal/<name>.shared.ts` in that feature (no Ticketing reference yet; follow the template) |
| A feature reads another feature's rows for its own decision | Prisma in its own service, read-only, with a comment that names the owner; prefer a `src/lib/` reader when a second feature needs the same read |
| Wire types used by both features | `@ticketing/shared` schemas and enums |
| A reaction that must not fail the original request | A BullMQ job enqueued after the commit (`backend-jobs`, J02) |

## Sharing a transaction

The shared primitive takes the caller's transaction client. The caller owns the transaction,
the business document, and the audit.

```ts
// src/lib/stock-position.ts (example name: Ticketing has no such file yet)
export async function postStockPositionChanges(
    tx: Prisma.TransactionClient,
    entries: StockPositionEntry[],
    context: StockPositionContext,
): Promise<StockPositionResult[]> { /* lock in fixed order, guard, write the quantity */ }
```

```ts
// a feature service
await prisma.$transaction(async (tx) => {
    const plan = await tx.replenishmentPlan.create({ data: { /* ... */ } });
    await postStockPositionChanges(tx, entries, { actor: actor.email, reason, plan_id: plan.id });
});
```

A service function that other code in the same feature may call inside a transaction takes
`db: Prisma.TransactionClient = prisma` as its last parameter.

## Lock order across features

When two features lock the same rows, they must take the locks in one documented order, or they
deadlock. The order lives next to the primitive:
- stock position (example, no Ticketing primitive yet): plan lock → distribution center row (`FOR SHARE`) →
  SKU row (`FOR UPDATE`) → balance rows in sorted order (`src/lib/stock-position.ts`);
A new lock joins the documented order; write it in the comment block.

## Side effects

| Need | Mechanism |
|---|---|
| May be lost and has a recovery (an external mirror) | `void enqueue<X>Sync(...)` after the write; the enqueue catches and logs |
| Must happen (import, planning run, cleanup) | A BullMQ job with a deterministic `jobId`; status endpoint for the user |
| Must happen and must stay consistent with a DB change | Open decision: Ticketing has no outbox (J02) |

Never call another feature only to trigger its side effect. That reverses the dependency.
