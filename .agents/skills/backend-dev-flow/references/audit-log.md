# Audit — Activity Log and Domain History

Rule S02: every mutating handler writes the activity log after the service succeeds. Rule S17:
durable history of documents lives in domain tables written in the same transaction. Ticketing has
two audit levels; use the one the change needs, often both.

| Level | Table | Written by | Lifetime | Use for |
|---|---|---|---|---|
| Activity log | `logging_activities` (`LoggingActivity`: `email`, `activity`, `description` ≤ 255, `created_at`) | Controller: `logActivity(c, …)` after the service call | Operational: the clean job (`ticketing:activity-log:clean`) prunes it | "Who did what" for every POST/PUT/PATCH/DELETE |
| Domain history | a `<document>_changes` table (for example `replenishment_plan_changes`, an example name: no Ticketing table yet), reversal and correction rows | Service, inside the `$transaction` of the change | Permanent; no update or delete path | Before/after of documents, approvals, reversals, sensitive actions (S13, S14) |

## Activity log — `src/lib/activity-logger.ts`

```ts
// LogActivities enum (Prisma): CREATE | UPDATE | DELETE | CLEAN | LOGIN | LOGOUT
export async function logActivity(c: Context, activity: LogActivities, description: string): Promise<void>;
export async function logActivityFor(email: string, activity: LogActivities, description: string): Promise<void>;
export async function logActivityForTransaction(tx: Prisma.TransactionClient, email: string, activity: LogActivities, description: string): Promise<void>;
```

- `logActivity` reads the email from `c.get("user")` (fallback `system@system.local`).
- `logActivity` and `logActivityFor` are fail-safe: they catch and log a write error, so an
  audit failure never fails a request that already committed.
- `logActivityForTransaction(tx, …)` writes inside the caller's transaction. Use it when the
  audit row must commit or roll back with the change (no Ticketing reference yet; follow the
  template). A failure then fails the change.
- Descriptions longer than 255 characters are cut with `...`.
- Workers and auth handlers without a user context use `logActivityFor(email, …)`.

### Use in a controller

```ts
// Example only: Ticketing has no distribution-center module yet.
export const createHandler = async (c: Context) => {
    const body = getValidated<RequestDistributionCenterDTO>(c, "json");
    const actorEmail = (c.get("user") as RequestUser).email;
    const data = await distributionCenterService.create(body, actorEmail);
    await logActivity(c, "CREATE", `Pusat Distribusi: ${data.name} [${data.code}]`);   // after success, before the response
    return sendSuccess(c, data, 201);
};
```

Description conventions: `<Entity>: <name> [<code>]` for create and update, `Soft deleted <entity> <slug>`,
`Restored <entity> <slug>`, `Cleaned <n> trashed <entities>`, `Enqueued <entity> import <id> mode=<mode>`,
`Report <entity>: csv, scope=<scope>, columns=<n>`. Never put a secret or a full payload in it (S03).

### R002 and its exemptions

`bun run check:conventions` (R002) finds every handler registered under POST/PUT/PATCH/DELETE
and fails when it does not call `logActivity`/`logActivityFor`. Exemptions live in `R002_EXEMPT`
in `apps/api/scripts/conventions/r002-log-activity.ts`, each with a reason and a date:
`refreshHandler` (token rotation) and `enqueueCleanHandler` (the worker logs). An exemption
matches the handler name in every module, so keep the list short. A new exemption needs a
reason and a date in the code, a test in `src/test/conventions/r002.test.ts`, and a review.

## Domain history — in the service transaction

```ts
// Example only: Ticketing has no replenishment-plan module yet.
await prisma.$transaction(async (tx) => {
    const updated = await tx.replenishmentPlan.updateMany({
        where: { id: plan.id, status: "DRAFT", version: plan.version },
        data: { status: "APPROVED", version: { increment: 1 } },
    });
    if (updated.count !== 1) throw staleVersion();
    await tx.replenishmentPlanChange.create({
        data: {
            plan_id: plan.id,
            type: "APPROVED",
            reason: null,
            before: { status: "DRAFT", version: plan.version },
            after: { status: "APPROVED", version: plan.version + 1 },
            created_by: actorEmail,
        },
    });
});
```

- The change model has a `type` enum, `reason`, `before` and `after` (`Json`), `created_by`,
  `created_at`, and `onDelete: Restrict` to its document.
- Redact `before`/`after`: no passwords, tokens, or file contents.
- A new document type with approvals, reversals, or corrections gets its own change table in the
  migration that creates the document. Write it in the module's `data.md`.

## Tests

- Route test: a mutating endpoint writes one `loggingActivity` row with the expected `activity`
  (query by `email` of the test token and `created_at` after the call).
- Service test: a document action writes one change row with the expected `type`, `before`, `after`, and `reason`.
- A failed action (409, 400) writes no change row.
