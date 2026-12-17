# 0021 Ticket waiting automation: stored wait schedule, system actor, waiting job, and business clock

Status: Accepted (2026-12-16, start bundle of the plan `docs/plans/2026-12-16-ticket-waiting-automation.md`).

## Context

Slice S10 lowers the priority of a ticket that waits for the Requester, reminds the Requester before each drop, and lets IT close a silent ticket (`docs/modules/ticket/automation/README.md`, FRM-IT-03 §VIII, T11, T15). Five facts do not fit the earlier decisions:

1. A drop and a reminder happen without a request. A job must find them, and the result must not change when the holiday list changes later (FRM-IT-03 §VIII "Perubahan daftar libur berlaku untuk jadwal yang dibuat setelahnya").
2. The history row of a drop has no person. `ticket_changes.actor_id` is required (S2), and FRM-IT-03 §XVII wants "Sistem".
3. The close right of T15 starts 5 working days after the wait starts. A change of priority to `low` clears the drop schedule but not that right (user Q2; FRM §XV).
4. QA needs a test clock on the test server (user Q1, Q8, D1, D2). The ticket services of S5, S6, S8, and S9 each read "now" in their own way, and the web compares some moments with the browser clock.
5. Tickets that wait at the release have no schedule. Their schedule starts at the release (user Q3, Q7).

## Decision

1. **The wait schedule is stored on the ticket.** `tickets` gets `priority_reminder_at`, `next_priority_drop_at`, `no_response_close_at`, and `wait_priority_dropped`. T9 sets them with `addWorkingDays` (ADR 0016 decision 4) and the holiday predicate of ADR 0017. The drop sets the next pair from the old drop moment. T10 and T15 clear them. A CHECK binds them to `waiting_requester`. No read recomputes a moment.
2. **A null actor is the system.** `ticket_changes.actor_id` becomes nullable. A CHECK allows null only for the type `priority_dropped`, and requires an actor for every other type. The answer names `actor` null, and the web shows "Sistem". No synthetic person row exists, so no person list, picker, or notification resolver can meet a fake person.
3. **One waiting job, set-based and guarded.** A BullMQ Job Scheduler runs every 5 minutes with a Redis `SET NX` lock (S9 pattern). Each run does three steps in order: adopt waiting tickets without a schedule, drop the due priorities, send the due reminders. The drop is one guarded `UPDATE ... FROM unnest(...) RETURNING` that matches the selected drop moment and priority, followed by the history rows and the notifications, in one transaction. The guard orders the drop and a concurrent answer under PostgreSQL row locking. A `dedupe_key` per moment or version stops a second notice. The job computes the next moments in TypeScript; no SQL copy of the working-day rule exists.
4. **One business clock.** `src/lib/clock.ts` exports `businessNow()`. It adds an offset fixed at the start of the process from `TEST_CLOCK_AT` (an instant). Every ticket service and ticket job uses it as the default `now`: S5, S6, S8 callers of `jakartaToday`, S9 target job, S10. Sessions, tokens, rate limits, links, and database `created_at` defaults keep the real clock. `env.ts` gets `DEPLOYMENT_STAGE` (`local`, `test`, `production`), required in the production mode. A test time with the stage `production` stops the API and the worker at the start.
5. **The server decides an open close.** The answers carry `no_response_close_open` and `close_open` (S6), computed with `businessNow()` at the read. The web compares no time. A browser clock can never agree with a test clock.
6. **T15 is its own route with a reason in the history.** `POST /tickets/:number/close-without-response` uses the S6 close gate and one validator row (`close_without_response`: `waiting_requester`, assigned, worker or IT Admin). The reason follows the S5 reject rule (1 to 1000 characters) and lives in the `closed_no_response` change row. The detail reads it as `close_reason`, as S5 reads `reject_reason`.
7. **The release adopts waiting tickets in the job.** Step 1 of the job gives the moments to a `waiting_requester` ticket without `no_response_close_at`, counted from the time of the run. It writes no version and no history. The first run after the deploy is the release moment of BR21.

Worked examples (Asia/Jakarta, no holiday unless named):

| Start | Priority | Reminder | Drop | Close moment |
|---|---|---|---|---|
| T9 Mon 11 Jan 2027 10:00 | high | Fri 15 Jan 10:00 | Mon 18 Jan 10:00 (to medium) | Mon 18 Jan 10:00 |
| Drop Mon 18 Jan 2027 10:00 | medium (after the drop) | Fri 22 Jan 10:00 | Mon 25 Jan 10:00 (to low) | unchanged |
| T9 Mon 21 Dec 2026 10:00, holidays 24, 25 Dec | high | Tue 29 Dec 10:00 | Wed 30 Dec 10:00 | Wed 30 Dec 10:00 |
| Rise from low Wed 13 Jan 2027 09:00 | high | Tue 19 Jan 09:00 | Wed 20 Jan 09:00 | unchanged |
| Adoption run Wed 3 Feb 2027 09:00 | high | Tue 9 Feb 09:00 | Wed 10 Feb 09:00 | Wed 10 Feb 09:00 |

## Consequences

- S10 changes the code of three slices: S6 T9 and T10, S5 change priority and reassign, and the S9 resolver. Each change has a route test in S10.
- Every ticket service of S5, S6, S8, and S9 switches its default `now` to `businessNow()`. The change is one default per service; the tests already pass `now`.
- The S10 migration runs after the S6 migration. The S10 contract lock waits for the S6 lock.
- On the test server the history and the bell show the database time, which differs from the test time. QA reads the moments in the detail.
- A long outage of the worker drops a priority twice in two runs, without the skipped reminders (A1).
- DevOps sets `DEPLOYMENT_STAGE` on every server before the release. A server in the production mode without it does not start.
- Residual risk: the stage is the only signal of a test server (user D1). A production server that DevOps sets to the stage `test` and gives a test time starts with a shifted clock. Two wrong values are needed, and the start writes a warning line with the offset. A guard on `NODE_ENV=production` alone would also refuse the test server, which may run in the production mode.
- The history answer allows `actor` null. A future reader of the history must handle it.

## Rejected options

- **A system person row as the actor.** It needs an ERP id that does not exist, appears in every person query, and can be picked or notified by mistake. The FRM names "kosong berarti sistem".
- **Moments computed at each read from `waiting_since`.** A holiday added later would move a schedule made before it, against FRM §VIII. The close right would also need the history to know the priority changes.
- **One job step per ticket with its own transaction.** A query per row (D09) and a long run when many tickets are due. The guarded set-based `UPDATE` gives the same safety.
- **A SQL function `add_working_days` (FRM §XV).** A second copy of the working-day rule beside `working-time.ts`. Two rules drift.
- **A test clock behind an HTTP endpoint.** A new surface that must stay off in production (user Q8).
- **A flag `TEST_CLOCK_ENABLED`.** A copied test environment turns the clock on in production (user D1).

## Revisit when

- The office works on Saturdays, or a holiday applies to some staff only (ADR 0017 → Revisit when).
- More than 500 tickets fall due in one 5-minute window. Then a run loops its batches.
- A second automatic change appears in the history. Then the actor CHECK names it, or the history gets an actor kind column.
- A deployment needs the test clock in the web too (for example a calendar that shows "today"). Then the session answer carries the server time.

## Amendment 2026-12-17

Decision 4 changes for one table. Every `ticket_changes` row takes `created_at` from the `now` of its service, which is `businessNow()` by default. Reason: `first_responded_at` and the wait moments use the business clock, and the `assigned` and `started` rows used the database clock. Under a test time the first-response card, the calendar bars, and the history mixed two clocks (user decision 2026-12-17, `docs/prd/frm-it-03-rev01.md` section 2 item 1; automation BR25). The column default `now()` stays as a fallback. Other `created_at` defaults, sessions, tokens, rate limits, and links keep the real clock. In production the offset is 0, so no stored time changes. Status stays Accepted.

### Exceptions: the ticket sites that keep the real clock

BR22 moves "every now that a ticket service or a ticket job writes or compares". The test clock exists to move the decisions of the ticket rules: targets, grace periods, and waits. Six sites keep the real clock on purpose. None of them decides a ticket rule. Each has a comment in the code that points here (QA finding Q5, review finding F1 of `docs/reviews/2026-12-17-rev01-followups-code-branch-r2.md`).

| Site | What it writes or compares | Why it keeps the real clock |
|---|---|---|
| `reply.service.ts`, `deleteReply`: `deleted_at` of a reply and of its files | An audit mark of a removal | No read compares it with "now". The same row has `created_at` with the database default (real). A business `deleted_at` would stand 400 days after its own `created_at`. The history row of the removal uses the business clock |
| `reply.service.ts`, `deleteAttachment`: `deleted_at` of a file | The same audit mark | The same reason |
| `reply.service.ts`, `issueAttachmentLink`: `expires_at` of a link | The end of a download link | The S3 signature of the link counts real time. The stored `expires_at` must match it (decision 4 already lists "links") |
| `notification.service.ts`: `seen_at` and `read_at` | The marks of the bell | Written beside `notifications.created_at` (real). Only `IS NULL` checks read them. The marks of one row stay on one clock |
| `notification-retention.service.ts`: the default `now` | The cutoff of 90 days against `created_at` | `created_at` is real time. With a business clock ahead of it, the cutoff passes every real row, and a test server purges the whole bell. The case "a notification created now survives the job" in `clock-default.offset.test.ts` pins it |
| `attachment-cleanup.service.ts`: the sweep cutoff | The age of an S3 object against one day | The age comes from the S3 listing, which is real time. With a business clock ahead, an upload in flight looks old, gets an `orphan_upload` row, and is deleted |

Residual risk: `ticket_replies.created_at`, `ticket_attachments.created_at`, and `notifications.created_at` keep the database default, as the amendment above says. Under a test time, a screen that shows the thread and the history together can show two clocks: the real time on the thread entry and the test time on its history row. The user decided on 2026-12-17 to keep this. A later change that moves these columns must also move the two guards above (retention and cleanup compare against them).
