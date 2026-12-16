# Example — Domain Action with a State Transition

`POST /replenishment-plans/:slug/approve` approves a `DRAFT` replenishment plan. It shows every
integrity rule a document action needs: replay first (S11), a row lock (D14), a version and
status check (D12), a change row for the history (S02, S17), the allocation guard (D08), and an
activity log only for the first success (S02).

This is an example. Ticketing has no replenishment-plan module yet (`docs/product-context.md` →
Implementation Status). No Ticketing reference yet; follow the template. The names `replenishment-plan`,
`stock-position`, and the permission key are example names; a real key also goes into the regenerated ERP manifest (ADR 0011).

## Contract (`@ticketing/shared` base schema, derived inline in the route)

The shared file exports only the base `RequestReplenishmentPlanSchema` (it holds `expected_version`,
`idempotency_key`, `reason`, and the create fields). The route derives the action body inline,
so no derived schema is exported (H01, Iron Law):

```ts
// replenishment-plan.route.ts — routes pick and require fields from the shared base schema
const ApprovePlanSchema = RequestReplenishmentPlanSchema
    .pick({ expected_version: true, idempotency_key: true, reason: true })
    .required({ expected_version: true });
```

Errors: 404 `REPLENISHMENT_PLAN_NOT_FOUND`, 400 `REPLENISHMENT_PLAN_STATE_INVALID` (only a
`DRAFT` plan can be approved), 409 `STALE_VERSION`, 409 `REPLENISHMENT_PLAN_APPROVED`, 409
`IDEMPOTENCY_CONFLICT`, 400 `STOCK_INSUFFICIENT` (the available quantity is gone).

## Service

```ts
/** Approves a draft plan once. Replays an identical retry. */
export const approve = async (slug: string, data: ApprovePlanInput, actor: PlanActor): Promise<PlanResult> => {
    const scope = `${APPROVE_SCOPE}:${actor.id}`;                         // key scoped per actor
    const reason = data.reason.trim();
    const requestHash = planRequestHash({ slug, expected_version: data.expected_version, reason });
    // Replay first: a retry after the version changed still returns the first approval.
    const replay = await findReplay(prisma, scope, data.idempotency_key, requestHash);
    if (replay) return { plan: replay, replayed: true };

    try {
        const outcome = await prisma.$transaction(async (tx) => {
            // Plan lock first, then the stock-position locks (lock order, D14).
            const [locked] = await tx.$queryRaw<Array<{ id: string }>>`
                SELECT id FROM replenishment_plans WHERE slug = ${slug} FOR UPDATE`;
            if (!locked) throw planNotFound();
            // A concurrent identical approve committed while this one waited.
            const concurrent = await findReplay(tx, scope, data.idempotency_key, requestHash);
            if (concurrent) return { replay: concurrent };

            const original = await tx.replenishmentPlan.findUniqueOrThrow({ where: { id: locked.id } });
            if (original.version !== data.expected_version) throw staleVersion();
            if (original.status === "APPROVED") throw new ConflictError("Rencana Replenishment sudah disetujui", "REPLENISHMENT_PLAN_APPROVED");
            if (original.status !== "DRAFT") throw new BadRequestError("Rencana Replenishment bukan draft", "REPLENISHMENT_PLAN_STATE_INVALID");

            // D08: guarded updates; allocated quantity never exceeds the available quantity.
            await reserveAllocation(tx, original.id, { actor: actor.email, reason });
            const updated = await tx.replenishmentPlan.updateMany({
                where: { id: original.id, version: data.expected_version, status: "DRAFT" },
                data: { status: "APPROVED", version: { increment: 1 }, updated_by: actor.email },
            });
            if (updated.count !== 1) throw staleVersion();
            // S17: the change row holds before and after, written in the same transaction.
            await tx.replenishmentPlanChange.create({ data: { plan_id: original.id, type: "APPROVED", reason, /* before, after, idempotency fields, created_by: actor.email */ } });
            return { planId: original.id };
        });
        if ("replay" in outcome) return { plan: outcome.replay, replayed: true };
        return { plan: await loadPlan(prisma, { id: outcome.planId }), replayed: false };
    } catch (err) {
        // A parallel identical request won the unique (scope, key): return its plan.
        return resolveConcurrent(err, scope, data.idempotency_key, requestHash);
    }
};
```

## Controller

```ts
export const approveHandler = async (c: PlanContext) => {
    const { slug } = getValidated<ParamReplenishmentPlanDTO>(c, "param");
    const body = getValidated<planService.ApprovePlanInput>(c, "json");
    const { plan, replayed } = await planService.approve(slug, body, actorOf(c));
    if (replayed) return sendSuccess(c, plan, 200);                        // no second activity log
    await logActivity(c, "UPDATE", `Setujui Rencana Replenishment ${plan.slug}: ${body.reason}`);
    return sendSuccess(c, plan, 200);
};
```

## Route

```ts
replenishmentPlanRoute.post(
    "/:slug/approve",
    requirePerm(PERMISSIONS.replenishmentPlanApprove.key),                 // dedicated key (S14); example name
    validate("param", ParamReplenishmentPlanSchema),
    validate("json", ApprovePlanSchema),
    approveHandler,
);
```

## Tests

- Success: one change row, the plan `APPROVED` with `version + 1`, the allocation reserved.
- Replay with the same key and body → 200, `replayed: true`, no new rows (T08).
- Same key, other reason → 409 `IDEMPOTENCY_CONFLICT`.
- Stale `expected_version` → 409 `STALE_VERSION`; a second approval with a new key → 409 `REPLENISHMENT_PLAN_APPROVED`.
- Parallel approvals with different keys → one success (T07, held-lock race).
- 401 without a token, 403 with `ticketing:replenishment-plan:read` only (T02).

A simpler state change without stock or idempotency (soft delete, status toggle) only needs the
conditional `updateMany` with a `count` check (D12) — `../backend-module/templates/04-service.md`.
