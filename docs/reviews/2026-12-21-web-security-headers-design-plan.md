# DESIGN+PLAN review: web security headers and public health

Reviewer: `codex:gpt-6-luna`, effort medium, read-only (`codex exec -s read-only`). Author: claude:sonnet.
Plan: `docs/plans/2026-12-21-web-security-headers.md`. Design: ADR 0026.

| Round | Reviewed commit | Verdict | Findings |
|---|---|---|---|
| 1 | `d6276922` | REVISE | F1 medium (T10 test command), F2 medium (T7 DB-fail case), F3 low (T11 SSO error URL) |
| 2 | `712a65c8` (delta of `d6276922..712a65c8`) | REVISE | F1 medium T04: T7 mocked the Prisma client |
| 3 | `740d86cf` (delta of `712a65c8..740d86cf`) | APPROVED | none open |

## Dispositions

- R1 F1 accepted. T10 now runs `bunx vitest run --config vitest.logic.config.ts <paths>` from `apps/web`.
- R1 F2 accepted. T7 injects failures at the external IO boundary (N3).
- R1 F3 accepted. T11 opens `/auth/sso-error?reason=provider_error`.
- R2 F1 accepted. The DB failure is injected at `PgClient.prototype.query`, the Redis failure at `redisClient.ping`. Prisma is not mocked (T04).

Round 1 limitation: the reviewer could not open the TanStack `start-server-core` and `start-plugin-core` files, so the nonce path (N1) is not reviewed. The T10 probe and the T11 browser check cover it.

Candidate lessons: none. A plan that injects a failure names the external IO boundary before it names a spy target.
