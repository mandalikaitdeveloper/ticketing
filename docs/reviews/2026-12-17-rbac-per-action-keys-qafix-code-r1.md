# CODE review — rbac-per-action-keys QA fixes r1

Date: 2026-12-17 · Reviewer: codex:gpt-6-luna (effort medium, read-only) · Author: claude:claude-sonnet-5-5 (Orca dd9c408a)
Commit reviewed: 7339964 · Scope: `git diff 9224e04..7339964` (delta)

Verdict: REVISE

| id | severity | file:line | finding | fix |
|---|---|---|---|---|
| F1 | medium | [auth.service.ts:74](/tmp/rbac/review-wt/apps/api/src/modules/auth/auth.service.ts:74) | **[Certain]** The transaction checks for an existing person without locking a row. If a keyless login starts while a concurrent first login with keys has inserted the person but not committed, its `findUnique` can see no row and skip `recordLogin`. The keyed login may then commit a person and key snapshot even though the keyless login started later. This leaves the person’s snapshot stale. | Serialize first logins by `sub` before checking existence, or use another transaction-safe approach that ensures the later login replaces the snapshot. Add a deterministic concurrent-login test that asserts the final person fields and keys. |
| F2 | low | [start-session.test.ts:107](/tmp/rbac/review-wt/apps/api/src/test/auth/start-session.test.ts:107) | **[Certain]** The test title says the person leaves the “assign path,” but it checks only the holder query and `listPersons`; it never attempts an assignment after key removal. | Exercise the assignment path after the keyless login and assert that the former holder is no longer assignable. |

[Certain] The tested sequential cases cover an existing person losing all keys, an unknown keyless login creating no person or department, and a session still being created. The AC9 and AB2 route tests assert successful creation and assignment for combined keys. I found no N+1 in the changed code; the added person lookup is a single query inside the transaction. The RBAC wording clarifies AC4’s two endpoints.