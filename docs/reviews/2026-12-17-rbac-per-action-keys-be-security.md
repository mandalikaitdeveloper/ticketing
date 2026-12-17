# Security review: rbac-per-action-keys (BE, tasks T7 to T13)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: merge-base with `origin/main`, contract commit `26e3eb5`, BE commits `7447f71` (T7), `7b1a3eb` (T8 to T11 source), and `cdee2b4` (tests, T12).

Scope: apps/api (`middleware/permission.ts`, `lib/validator.ts`, `lib/persons-holding.ts`, `lib/person-directory.ts`, `modules/auth/auth.service.ts`, `modules/application/**` route, controller, and service files of ticket, work, reply, summary, dashboard, notification, category, holiday, department, person, it-calendar, target-default, and me; new and migrated tests)
Skill: backend-security-review
Findings: none of severity high or medium; two low notes F1 and F2 (accepted, see Findings)
Remediation: none needed for the notes
Re-review: the checklist and the walk below were run on the diff `git diff $(git merge-base origin/main HEAD)..HEAD -- apps/api`; the `bun run check:security` output is in the Scan section

Status: PASS

## Routes reviewed

All 54 guarded routes of the `application` modules are in `src/test/ticket/ticket-route-keys.table.ts` with their keys and scope. `me/` and `modules/auth/` keep their S01 exceptions.

- The arch test `rbac-keys.arch.test.ts` compares the table with the route files in both directions. A mutation (the holiday list route guarded by `holiday:manage`) made it fail, and the mutation was reverted.
- The route test `route-keys.route.test.ts` calls each row with no token (401), with a token that holds no key and one that holds a foreign key (403, `is_system` false), and with each single key of the row (not 401, not 403).
- A second arch test bans `requireRole`, `deriveRole`, `holdsItStaffKey`, `holds_*_key`, and `ticketing:role:` in `apps/api`, `apps/web`, and `packages/shared` source.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| BR1, BR2 (no role, one guard per key) | `middleware/permission.test.ts`, `arch/rbac-keys.arch.test.ts` |
| BR3 to BR5 (scope by key, 404 out of scope, 403 without key) | `ticket/ticket.route.test.ts`, `ticket/work/*`, `ticket/reply/*`, `ticket/ticket.read.service.test.ts` |
| BR8, AB3 (the `is_system` bypass skips the actor keys) | `middleware/permission.test.ts`, `ticket/ticket.route.test.ts` |
| BR10 (holders of a key from the directory) | `lib/persons-holding.test.ts`, `ticket/notification/*`, `it-calendar/*`, `department/person/*` |
| BR12 (`/me` has no role) | `me/me.route.test.ts` |
| BR14 (calendar filters by key) | `it-calendar/it-calendar.service.test.ts`, `it-calendar/it-calendar.route.test.ts` |
| BR16 (migration backfill) | `migration/rbac-person-permissions.migration.test.ts` |
| BR18, AC23 (route table) | `arch/rbac-keys.arch.test.ts`, `ticket/route-keys.route.test.ts` |
| AB16 (a person that lost the keys) | `ticket/ticket.route.test.ts`, `ticket/reply/reply.delete.route.test.ts` |

## Findings

- **F1 (low, accepted, AB9, S05):** the key snapshot in `person_permissions` follows the last login. A person that lost `ticket:assign` in ERP can still receive an "IT Admin" notification until the next login. The click gives 404 or 403 because the guard reads the session keys. Disposition: accepted; the README names it, and ERP ends the sessions on a Jabatan change (BR17).
- **F2 (low, accepted, S05):** `GET /api/app/it-calendar/entries` lists the bars of all tickets for any holder of `calendar:read`. The extended fields and the ticket link follow the read keys (`can_open`, `detail`). This is the unchanged design of ADR 0019; the change only moves the decision from the role to the keys.

No finding of severity high or medium.

## Remediation

None needed.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): every route has `requirePerm` or `requireAnyPerm` before `validate`. A key that is missing gives 403 before any row is read (`actionScope`, `postReply`). A row outside the scope gives 404, the same body as a missing number, so a person cannot probe ticket numbers. The work and close actions lock only rows in scope.
- Identity: the keys come only from the session (`effectiveKeys` in `sessionActor`). No body, query, or header names a key, a sender, or an actor (AB7).
- SQL (D03, D04, D09): the new SQL uses tagged templates only (`holdsKeySql`, `scopeSql`, `recordLogin`). The key write in `recordLogin` filters the keys with `isValidPermissionKey` and binds them as one array. The diff holds no `$queryRawUnsafe`, `$executeRawUnsafe`, `as any`, `z.coerce`, or `console.*` (grep on the diff: 0 hits).
- Input (S06): no body or query schema changed in this track.
- Data exposure and logs (S03, S26): `/me` no longer returns `role`. Each dashboard card and counter is null or 403 without its key. No new log line carries a key or a token.
- Token size: the login test builds an access token with all 32 keys and checks that it stays under 4 KB.
- Configuration: no variable, dependency, or CORS change (`git diff` of `bun.lock` and the `package.json` files against the merge-base is empty). `bun audit` reports one critical and two moderate advisories in the dev server of Vite (apps/web scope, no change in this branch); they are outside this scope.
- Fraud and integrity: the stored sender label of a reply is derived from the granting key on the server. A person cannot choose it. The idempotency replay checks the scope again before it returns a stored answer.
- Resource limits: the holder reads are single queries (`EXISTS` or one `findMany`); no loop runs a query per row (D09).
- Test hygiene: every 403 test uses `is_system: false` and a limited key set (L054).

QA fix re-check (Q2, commit `34a74db`, `auth.service.ts`): a login without a key now updates an existing person and empties its key snapshot. The lookup is `tx.person.findUnique` by the `sub` of the verified ID token inside the login transaction; no request input reaches it. An unknown person without a key still gets no row (AC32). The change only removes access (fewer keys), never adds it. Dispatch 2 (CODE delta F1): the login transaction now takes `pg_advisory_xact_lock(hashtextextended('person-login:' || sub, 0))` (tagged template, `lockLoginOfSub` in `lib/person-directory.ts`) before the existence check, so a keyless login cannot miss the uncommitted insert of a parallel keyed first login. The lock is the first in the order (login lock, departments, persons) and ends with the transaction; a held-lock race test and a mutation (lock removed → test fails) prove it. Scan after the QA fixes: `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` → `security-quality: PASS (215 changed files, 2 security scope(s))`, exit 0.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| ticket reads and writes | ok: keys come from the session only | ok: unchanged idempotency | ok: 403 without the key | ok: 404 outside the scope | n/a | ok: unchanged state guards | n/a |
| work and close actions | ok | ok: version and lock unchanged | ok: key checked before any row | ok: assigned or close scope, 404 | n/a | ok | n/a |
| reply and attachment links | ok | ok: replay re-checks the scope | ok | ok: 404 | n/a | ok | ok: link needs a read key and the scope |
| summary, dashboard, notification | ok | n/a: reads | ok: null counter or 403 | ok: own person only for notifications | n/a | n/a | n/a |
| settings and directory | ok | ok | ok: separate read and manage keys | n/a | n/a | n/a | n/a |

### Coverage (owasp.md)

- Idempotency: not found. The replay path keeps its checks and adds the scope check.
- Race conditions: not found. The row locks and version checks are unchanged.
- N+1: not found. No query runs per row.
- A01 Access control / API1 / API5 / API7: found, low (F1, F2). The route table and the tests cover each route.
- A02 Misconfiguration / API8: not found. No configuration changed.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: n/a. No token or key code changed.
- A05 Injection: not found. Tagged templates only.
- A06 Insecure design / API6: not found. The `is_system` rule is explicit (BR8) and tested.
- A07 Authentication / API2: not found. `authenticate` is unchanged.
- A08 Data integrity: not found. The migration test pins the backfill, the CHECK, the key, and the cascade.
- A09 Logging and alerting: not found. No log changed.
- A10 Exceptional conditions: not found. The 403 and 404 cases are tested.
- API3 Object properties: not found. `role` is gone from `/me` and from the person list.
- API4 Resource consumption: not found. The calendar cap and the staff ceiling are unchanged.
- API9 Inventory: not found. The route table is the inventory.
- API10 Third-party APIs: n/a.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD`: the output is recorded in the hand-off report of the BE track (the file cannot hold the result of the run that it enables).
