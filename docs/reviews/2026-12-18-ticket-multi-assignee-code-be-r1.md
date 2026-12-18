# CODE review be r1 — ticket-multi-assignee

- Reviewed commit: `5ee0187` (be track, diff from fork `bfb1b70`)
- Reviewer: AGY 1.6.0, `gemini-4-neon-high`, `--mode plan --sandbox`, disposable worktree

## Reply

Verdict: REVISE
Summary: Production logic for helper scope, locking, writes, history, notifications, counters, workload, and calendar matches ADR 0025 and the module docs, with no high-severity security or integrity defect found [Certain]. Three medium test defects leave key new behaviors effectively untested (actor exclusion on helper removal, `changedParts` activity log text, and queue helper grants), so a revision is required before approval [Certain].

Findings:
- id: F1
  severity: medium
  rule: T01
  path: apps/api/src/test/ticket/ticket.reprioritize.service.test.ts:172-181
  evidence: The test titled `"BR43: the actor is no recipient when the actor is a helper"` only adds `adi` as a helper (`await addHelpers(ticket, adi)` at line 175) and never adds `admin`. When `admin` saves `helper_ids: []`, `admin` is not in `removed_ids`, so `expect(rows.some((row) => row.recipient_id === admin.person.id)).toBe(false)` passes even if `id !== input.actor_id` is deleted from `notifyHelperChanges` (`apps/api/src/modules/application/ticket/notification/notification.service.ts:125`). No other test covers an actor removing themselves as a helper.
  fix: Add `admin` to the helper list before removal (`await addHelpers(ticket, admin, adi)`), then assert that `ticket_helper_removed` has only `[adi.person.id]` and that `admin.person.id` has no row while both helper rows were deleted.

- id: F2
  severity: medium
  rule: S02, T01, T02
  path: apps/api/src/test/ticket/ticket.route.test.ts:1615-1629
  evidence: Line 1624 maps the activity log description (`(await adminRows()).map((row) => row.description ?? row.activity)`) and only asserts `.toHaveLength(1)` instead of asserting the text. No test anywhere asserts the formatted subject produced by `changedParts` (`apps/api/src/modules/application/ticket/ticket.controller.ts:19-28,132`) for helpers alone (`"Ubah pendamping tiket TKT-<n>"`) or combined with priority and schedule (`"Ubah prioritas dan pendamping tiket TKT-<n>"`, `"Ubah prioritas, jadwal, dan pendamping tiket TKT-<n>"`), despite plan N7 ("activity text names the parts") and `api.md:200`.
  fix: Assert the exact `description` values on `adminRows()` in `ticket.route.test.ts` for helpers alone (`Ubah pendamping tiket TKT-${ticket.number}`) and at least one multi-part combination (e.g., priority + helpers, and priority + schedule + helpers).

- id: F3
  severity: medium
  rule: T01
  path: apps/api/src/test/ticket/ticket.queue.service.test.ts:331-339
  evidence: The test `"AC106: an IT Admin who is a helper of a row gets reply there and the admin actions from the all relation"` passes `presetKeys({ it_admin: true }, ["ticketing:ticket:reply-assigned"])` on an `in_progress` ticket and asserts `toContain("reply")` and `not.toContain("start")`. Because `PRESET_IT_ADMIN` already includes `ticketing:ticket:reply-all` (`packages/shared/src/rbac/permission-presets.ts:31`), `reply` is granted via the `all` relation even if `listAssignmentQueue` (`apps/api/src/modules/application/ticket/ticket.service.ts:383`) passed `helper_ids: []`. Furthermore, `start` is never allowed on `in_progress` and the session lacks `ticketing:ticket:work`, making `not.toContain("start")` vacuous.
  fix: Test with a session holding `[PERMISSIONS.ticketing.ticketReadAll, PERMISSIONS.ticketing.ticketReplyAssigned, PERMISSIONS.ticketing.ticketWork]` (without `ticket:reply-all`) across two `in_progress` tickets (one where the viewer is a helper, one where they are not): assert `reply` is present only on the helper row and `request_info`/`resolve` are absent on both.

- id: F4
  severity: low
  rule: T09, D09
  path: apps/api/src/test/ticket/ticket.read.service.test.ts:157-172
  evidence: The test titled `"AC105: the history shows the current names of the helpers and the PIC in before and after, from one batched read"` verifies the renamed outputs but never records SQL statements to prove a single batched `persons` query. Separately, `apps/api/src/test/ticket/ticket.reprioritize.service.test.ts:107-117` tests the unchanged-list no-op with a single helper (`[adi]`), leaving order-independent set comparison (`[bima, adi]` vs `[adi, bima]`) unexercised.
  fix: Record SQL queries with `PgClient.prototype.query` in the history test across multiple rows/helpers to assert one `persons` lookup, and extend the no-op test in `ticket.reprioritize.service.test.ts` to pass two helpers in reversed order (`[bima, adi]` when stored as `[adi, bima]`) and assert `changed: false`.

- id: F5
  severity: low
  rule: D09, G07
  path: apps/api/src/modules/application/ticket/ticket.service.ts:361
  evidence: `listAssignmentQueue` calls `helpersOfTickets(rows.map((row) => row.number))` even when `unassigned` is `true`, issuing an always-empty `ticket_helpers` query on every unassigned queue page load (`tickets_pic_not_helper` guarantees unassigned tickets have no helpers). Two minor cleanups in touched files: `apps/api/src/modules/application/ticket/ticket.controller.ts:27` uses non-null assertion `parts[0]!` (G07), and `apps/api/src/modules/application/it-calendar/it-calendar.service.ts:185` comment says `"Three reads in all"` while `listEntries` now executes four queries.
  fix: Short-circuit in `listAssignmentQueue` with `unassigned ? new Map() : await helpersOfTickets(rows.map((row) => row.number))`, replace `parts[0]!` with `const [first] = parts; if (first === undefined) return "prioritas"; if (parts.length === 1) return first;`, and update the `it-calendar.service.ts:185` comment to four reads.


## Dispositions (ARC)

- F1–F3 (medium) — accepted; fixed by BE with mutation proofs.
- F4 (low) — set comparison accepted and fixed; the SQL-count proof of the history read is an accepted risk (one batched read is visible in code).
- F5 (low) — accepted; fixed.
