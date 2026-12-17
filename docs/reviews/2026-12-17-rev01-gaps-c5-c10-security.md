# Security review: rev01-gaps-c5-c10

Scope: apps/api (modules `me`, `ticket` (edit, detail), `ticket/notification`, `ticket/work/jobs/ticket-waiting`, `ticket/notification/jobs/target-missed`, `it-calendar` utils), `packages/shared` (`ticket-late`, ticket and notification schemas, me schema), migration `notification_drop_priority`
Skill: backend-security-review
Findings: none (3 low notes, accepted below)
Remediation: none needed
Re-review: the diff was read again after the rebase onto `origin/main` (3ff6b46); `bun run check:security` output is recorded below
Status: PASS

Date: 2026-12-17 · Branch: `bugfix/rev01-gaps-c5-c10` · Reviewer: claude:claude-sonnet-5-5 (the builder). The CODE review by another model family follows.

## Security Review — C5, C7, C9, C10

Routes reviewed: 0 new, 0 changed gates. Touched handlers keep their gates: `GET /api/app/me` (self-service, S01 exception), `PATCH /api/app/tickets/:number` (Requester gate), `GET /api/app/notifications` (notification gate), `GET /api/app/tickets/:number` (detail). The waiting job and the target job have no route.

### 🔴 Must fix
None.

### 🟡 Should fix
None.

### Notes (low, accepted)
1. `me.service.ts`: one added read of `persons` by the session `sub`. The `sub` comes from the checked session row, never from the request (S10). The read selects only `department.display_name`. No new field is exposed beyond a label the person already sees. Accepted.
2. `ticket.service.ts` `editTicket`: the `reclassified` lookup runs only when the request names another type or category, inside the locked transaction (D12, D14). Reclassify (`changeTicketType`) locks the same row, so the two writes serialize. No race window. Accepted.
3. Migration `notification_drop_priority`: the CHECK runs one way, so an old `priority_dropped` notice with no history row keeps NULL. This is a data-quality choice, not an access change. The wire field is nullable. Accepted.

### Coverage (owasp.md)
- Idempotency: n/a: no create or post endpoint changed. The edit keeps its version check (`STALE_VERSION`). The job inserts keep the unique `(recipient_id, dedupe_key)` with `skipDuplicates` (unchanged).
- Race conditions: found none. The lock check of C9 reads history inside the row-locked transaction (`lockOwnTicket`); `changeTicketType` takes the same lock. Tested: AC64 and the "lock stays after the Admin changed back" case. The job guards are unchanged.
- N+1: not found: `_count` with a filter sits in the existing `DETAIL_SELECT` query (one query). The bell adds a column to the existing select. The job adds a column to one `createMany`. The `me` read adds one query, no loop.
- A01 Access control / API1 / API5 / API7: not found: no route or gate changed. C9 narrows what the Requester can write. `/me` reads only the own session and the own person row (S05). The bell stays scoped by `recipient_id`.
- A02 Misconfiguration / API8: n/a: no config, CORS, or header change.
- A03 Supply chain: n/a: no dependency change.
- A04 Cryptography: n/a.
- A05 Injection: not found: the migration SQL has no user input. Code changes use Prisma or the existing tagged templates (the job SQL keeps `Prisma.sql`).
- A06 Insecure design / API6: not found: C9 closes a business flow gap (the Requester could undo an Admin fix). The server decides the lock from history, not from a client flag.
- A07 Authentication / API2: n/a: no auth change.
- A08 Data integrity: found none: the CHECK `notifications_priority_by_type` keeps a level on `priority_dropped` only. The backfill reads history rows of the same ticket and version. The migration test covers a missing history row and an odd key.
- A09 Logging and alerting: n/a: the edit keeps its `UPDATE` activity log. No new log field. The 409 is rendered by `errorHandler`.
- A10 Exceptional conditions: found none: `TYPE_CATEGORY_LOCKED` is a stable 409 `ConflictError` with a fixed Indonesian message. No Prisma text reaches the client.
- API3 Object properties: found none: the new fields `type_category_locked` (boolean) and `priority` (enum or null) are mapped by hand in `toTicketDetail` and `toItem`. The `me` field `division` shows a display name, not an id.
- API4 Resource consumption: not found: no new unbounded query; `take` limits are unchanged.
- API9 Inventory: n/a: no new route. The module docs list the new 409 code and fields.
- API10 Third-party APIs: n/a.

### ✅ Checked, no issue
- Authorization: 4 touched handlers keep their gates and their 401, 403 tests; the `me` route keeps its 401 and own-session tests.
- SQL: the target job changes `<=` to `<` in an existing tagged template. No `Unsafe` call added.
- Fraud and integrity: the lock and the level are server decisions. The Requester cannot send `type_category_locked` or `priority` (strict request schemas).
- Business rules to tests: department BR23 (AC33, `me.route.test.ts`), ticket BR33 (AC64, AC65: `ticket.edit-locked.service.test.ts`, `ticket.route.test.ts`), automation BR26 (AC38: `late-predicate.test.ts`), notification BR23 (AC41: `ticket-waiting.job.test.ts`, `notification.bell.service.test.ts`, the migration test).

### Abuse-case walk
| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| PATCH /tickets/:number | ok: another type after a reclassify gives 409 and writes nothing (AB, AC64) | ok: version check | ok: Requester gate | ok: 404 for another owner | n/a | ok: only `new` and unassigned | n/a |
| GET /me | ok: no input | n/a | ok | ok: own session only | n/a | n/a | n/a |
| GET /notifications | ok: no input | n/a | ok | ok: own rows only | n/a | n/a | n/a |

## Scan output

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (base 3ff6b46, after the evidence commit):

```
security-quality: PASS (38 changed files, 1 security scope(s))
```
