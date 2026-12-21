# CODE review r1 — remove integration API (whole branch, O7)

Stage: CODE (Full, whole branch after the be and fe merges). Reviewer: codex:gpt-6-luna (effort medium), read-only.
Reviewed commit: dcec3213. Base: 8e80dd50. Round 1 of 5.
Command: `codex exec -s read-only -c approval_policy=never -m gpt-6-luna -c model_reasoning_effort=medium`. Exit 0.

Verdict: APPROVED

Summary (reviewer): the migration drops only the foreign key, the two tables, and the enum; `schema.prisma` matches. The plan
ledger records the cross-track checks and the verify results.

Findings: none.

Reviewer limitation: it ran no grep. The author ran the cross-track grep of the spec on dcec3213
(`integration-client|integrationRead|integrationManage|IntegrationClient|IntegrationApiKey|authenticateIntegration|requireScope|/api/integration|INTEGRATION_`
over `apps packages scripts`, `.ts .tsx .json .prisma`). Hits: `removed-integration.route.test.ts` and
`drp-baseline.test.ts` (they assert absence), `permissions.test.ts` (`RETIRED_INTEGRATION_KEYS`, asserts rejection), and
`requireScopeAfterLock` in the ticket services (a different symbol). No live reference remains.
