# Security review — ticket helpers, BE track (T7 to T12)

Scope: apps/api (modules ticket, it-calendar, department/person; commits e6ebfb8 to e93ec1e6 on feature/ticket-multi-assignee-be; contract lock 7bb3029)
Skill: backend-security-review
Findings: 0 must fix; 5 should fix (F1 S22/D14, F2 T11, F3 T07, F4 D13, F5 A08). Nobody changed a route, a permission key, or an error code.
Remediation: F1 fixed (beb77bac), F2 fixed (69411402), F3 fixed (6a52fcca), all by BE. F4 is fixed by ARC in the feature branch (new migration). F5 is rejected by ARC (see the item). The proposed fix of each finding stays below as the record.
Re-review: after the BE fix launch (2026-12-18). `bun run --cwd apps/api gate` 0 error, 22 arch tests pass; affected API tests (ticket, it-calendar, department) 2144 pass and 0 fail (2138 at the checkpoint plus 6 new tests); `test:migration` 205 pass; `bun run check:parity` 0 error. The F1 tests failed before the fix (RED: the call waited on the held lock) and pass after it. The F3 test fails when the locked helper re-check is removed (checked by hand, then restored).
Status: PASS

`Status: PASS` means no must-fix finding. The scanner of `check:security` accepts only this exact line.

## Routes reviewed

No route is new. The helper rules run behind the existing routes, each with its own gate (S01):

| Route | Gate | Change |
|---|---|---|
| POST `/tickets/:number/assign`, `/reassign`, `/change-priority` | `requirePerm(ticket:assign)` | optional `helper_ids` |
| GET `/tickets/:number`, `/changes` | `requireAnyPerm(read-own, read-assigned, read-all)` | helper scope (`team`), helpers in the answer |
| GET/POST `/tickets/:number/replies`, POST `.../attachments/:id/links` | `requireAnyPerm` of the read or reply keys | helper scope after the lock |
| DELETE `/replies/:id`, `/attachments/:id` | `requirePerm(reply-own)` | none (a helper has no reply-own key: 403 at the gate, 404 in the service) |
| POST start, request-info, resolve, close, close-without-response | work and close keys | none (PIC scope; a helper gets 404, AB22) |
| GET `/tickets/assignments`, `/worklist`, `/counters`, `/dashboard/workload`, `/dashboard/late`, `/persons`, `/it-calendar/entries` | unchanged | helpers in rows and counts |

## Must fix

None.

## Should fix

1. **`ticket.service.ts` `listTicketChanges` and `reply.service.ts` `issueAttachmentLink` — lock before the scope check (S22, D14).**
   A caller who holds `read-assigned` takes `FOR SHARE` on any ticket number before the helper read decides the 404. The lock lasts only for the check. A staff member who sends many requests for one ticket can still delay an IT Admin write on it (`FOR UPDATE` waits for `FOR SHARE`). `postReply` has a non-locking fast path first; these two have none.
   Fix: add the non-locking `prisma.ticket.findFirst({ where: { number, ...scopeWhere(session, "read", person.id) } })` before the transaction and answer 404 on a miss. Keep the locked re-check for AB25.
   **Status: fixed in beb77bac.** Both reads run the unlocked pre-check first and keep the locked helper re-check. Two tests hold `FOR UPDATE` on the ticket from another connection: an IT Staff outside the team gets 404 at once, with no wait (RED before the fix: the call waited).

2. **Test gap — BR38, "a helper never deletes a reply" (T11).**
   `DELETE /replies/:id` and `DELETE /attachments/:id` give a helper 403 at the gate (no `reply-own` key). A helper who also holds `reply-own` gets 404 from `lockOwnTicket` (requester filter). No test names this case.
   Fix: one service test and one route test: a helper with the IT Staff and Requester keys deletes the reply of the PIC and an own reply on a ticket of another Requester, and gets 404.
   **Status: fixed in 69411402** (test only; the behavior was already correct, so no RED). Three tests: `deleteReply` and `deleteAttachment` services, and the two routes. A helper with the IT Staff and Requester keys gets 404 for a reply and a file of the PIC and of the own. No reply, file, version, history row, or object changes. A helper with only the IT Staff keys already gets 403 at the gate (route tests, `staff`).

3. **Test gap — AB25 on the history read (T07).**
   `flow.md` says the history read also locks and reads the helpers after the lock. Only the reply post and the attachment link have a held-lock race test.
   Fix: add the same held-lock test for `listTicketChanges`, or ask ARC to drop the lock from that read (a read has no write to order against) and update `flow.md`.
   **Status: fixed in 6a52fcca** (test only, first option). A helper removed while the history read waits for the ticket lock gets 404. The test fails when the locked re-check is removed.

4. **`apps/api/prisma/migrations/20261218150844_ticket_helpers` — `ticket_helpers_need_pic` fires on a stale row (D13).**
   The migration test found that the deferred AFTER INSERT trigger checks `NEW` at commit, also when the same transaction deleted that row. A transaction that inserts a helper row, deletes it, and makes that person the PIC is refused. The service never does this: `planHelpers` refuses the new PIC in the list and never inserts and deletes one person in one save. The rule holds, but the trigger is stricter than data.md → Invariants.
   Fix (ARC, new migration): in the function, `RETURN NULL` when `NOT EXISTS (SELECT 1 FROM ticket_helpers WHERE ticket_number = NEW.ticket_number AND person_id = NEW.person_id)`. Add the case to `ticket-helpers.migration.test.ts`.
   **Status: fixed by ARC (feature branch).** ARC writes the new migration. BE does not touch `apps/api/prisma/`.

5. **Duplicate helper read in two features (A08, DRY rule 3 of AGENTS.md).**
   `helpersOfTickets` exists in `ticket.service.ts` and in `it-calendar.service.ts`, because no feature imports another feature's service and `apps/api/src/lib/` is outside the BE write list.
   Fix (ARC or a BE task with `src/lib/` in its ownership): move it to `apps/api/src/lib/ticket-helpers.ts` and import it from both services.
   **Status: rejected by ARC.** Reason: only a service imports `config/prisma`, and no feature service imports another feature's service (A08, AGENTS.md backend rules). A file in `src/lib/` would need `config/prisma`, so the move would break the layer rule. The two small reads stay in their own features.

## Coverage (owasp.md)

- Idempotency: n/a for the three S5 writes. They have no `idempotency_key` by design (S5 decision 3): a replay carries the old version and gets 409 `STALE_VERSION`. Checked: `ticket.reassign`, `ticket.reprioritize` stale-version tests save no helper row. The reply post keeps its S11 key rules: a helper reply goes through the same `idempotency_key` path (tests of reply.post).
- Race conditions: not found. Checked: every helper write runs under the S5 `FOR UPDATE` (assign, reassign, change priority); two parallel saves give one winner and one 409 (`ticket.reprioritize`); a helper removed while a reply or a link waits is refused (AB25 tests); the two deferred triggers back the rules in the database (migration test).
- N+1: not found. Checked: the queue and the calendar read the helpers of a page in one statement (statement-count tests); the worklist, the counter, `open_tickets`, and the workload add no statement per row.
- A01 Access control / API1 / API5 / API7: found F1 (lock before scope) and F2 (test gap). Checked: scope is read after the lock and `scopeCovers` decides (AB23, AB25); a helper gets reply and no work action (validator `team` relation vs `assigned`); `change_helpers` needs `ticket:assign` (`all` relation); a Requester gets 403 on `helper_ids` (AB19); another IT Staff gets 404 on detail, history, thread, post, and link.
- A02 Misconfiguration / API8: not found. No env variable, CORS, or header change.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: n/a. No token, key, or hash change.
- A05 Injection: not found. All new raw SQL is tagged templates with array parameters (`= ANY(${ids}::int[])`, `::text[]`); no `Prisma.raw`; no `$queryRawUnsafe`. The activity text is built from constants and the ticket number.
- A06 Insecure design / API6: not found. A helper's reach is read and reply on one ticket; the PIC keeps every work and close action. The IT Admin can add itself as a helper: this gives reply on that ticket only, no new key.
- A07 Authentication / API2: n/a. No session or token change.
- A08 Data integrity: found F4 (trigger on a stale row) and F5 (duplicate read). Checked: both invariants (helper needs a PIC; the PIC is no helper) have a constraint trigger and a service check (422 before any write); a failed history or notice insert rolls the helper rows back (tests).
- A09 Logging and alerting: not found. The change row records the old and new helper lists with the actor (BR47); the activity log names the changed parts without user text.
- A10 Exceptional conditions: not found. An unknown, non-IT, repeated, or uppercase helper id gives one generic 422 "Pendamping tidak valid": it does not say which case holds, so it cannot enumerate people. A failed write leaves no helper row.
- API3 Object properties: not found. `helpers` is `{ id, name }` (strict schema, no email, no key flag); `viewer_relation` and `role` are enums. The Requester and every calendar viewer see the helper names: BR44 and BR45 require it, as the PIC name is already public to them.
- API4 Resource consumption: not found. `helper_ids` has at most 100 entries (shared schema) and the service reads them with one query; the queue, the worklist, and the calendar keep their `take` and cap; the new `EXISTS` filters use the index on `ticket_helpers.person_id` and the primary key.
- API9 Inventory: not found. No route is added; `docs/modules/ticket/assignment/api.md` lists the changed rows.
- API10 Third-party APIs: n/a. No outbound call.

## Checked, no issue

- Authorization: 0 new routes; the 17 routes above keep their gate. 401 and 403 route tests exist for the three writes with `helper_ids` (`ticket.route.test.ts`), the work endpoints give a helper 404 (`work.route.test.ts`), the thread and link give another IT Staff 404 (`reply.route.test.ts`, `attachment.link.route.test.ts`).
- SQL: tagged templates only; no dynamic `orderBy` was added.
- Input: `helper_ids` is `z.guid()`, at most 100, unique after lowercase (shared schema, contract lock). The service also refuses a repeated id and an uppercase id.
- Data exposure: no id of a key, no email, no flag in any new field.
- Fraud and integrity: no price, amount, or document status is involved. A helper change writes one history row and bumps the version (D08); `STALE_VERSION` guards every save.
- Notice behavior (observation, no finding): a reassign that lists the old PIC as a helper sends that person both the previous-assignee notice and a helper-added notice. This follows BR41 and BR43 as written; the product owner may want one notice.

## Abuse-case walk (the three S5 writes and the helper read paths)

| Endpoint | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| POST assign, reassign, change-priority with `helper_ids` | ok: the actor, status, and version come from the server; a body `version` is checked (S10) | ok: stale version gives 409; two parallel saves give one winner (D14) | ok: 403 for Requester and IT Staff (AB19) | ok: a non-IT or unknown helper gives 422, nothing saved (AB24) | ok: at most 100, unique; 101 gives 422 | ok: `resolved`, `closed`, `rejected`, `cancelled` give 409 (AC98) | n/a |
| GET detail, history; GET and POST replies; POST link | ok: no actor or relation in the input | ok: reply keeps its idempotency key | ok: key gate 403 | ok: another IT Staff gets 404; a removed helper gets 404 (AB23, AB25) | n/a | ok: reply only in the three live statuses | ok: file rules of S3 unchanged |
| POST start, request-info, resolve, close, close-without-response | ok | ok: stale version | ok | ok: a helper gets 404 (AB22), nothing changes | n/a | ok | n/a |
