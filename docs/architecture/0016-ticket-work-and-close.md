# 0016 Ticket work and close: worker check, thread kinds, grace period, and lateness mark

Status: Accepted (2026-12-16, start bundle of the plan `docs/plans/2026-12-16-ticket-work-close.md`).

## Context

Slice S6 adds the work of the IT Staff: start (T7), request info (T9), the answer of the Requester (T10), resolve (T12), "Masih bermasalah" (T13), and close (T14) (`docs/modules/ticket/work/README.md`). Four facts do not fit the decisions of ADR 0013 and ADR 0015:

1. The actor of T7, T9, and T12 is "the assigned staff" (FRM-IT-03 §VII). The user decided that an IT Admin who holds the IT Staff key and is the assignee also works on the ticket (S6 Q2). The derived role of that person is IT Admin. A role check alone refuses that person, and a key check alone admits an `is_system` account, because `requirePerm` lets it pass every key.
2. T9, T12, and T13 each carry a text and files that the other side must read in the thread (FRM-IT-03 §XIII comment kinds; S6 Q6). The S3 thread (`ticket_replies`) has no kind.
3. A resolved ticket may close only 5 working days after the resolve (S6 Q1). ADR 0015 and ADR 0017 gave the working-day count to S10. S6 needs it first. The S8 contract (ADR 0017) is locked before S6, so the count skips the holiday dates (user Q8). A later change of the holiday list must not move a schedule made before it (FRM-IT-03 §VIII).
4. "Lewat target" depends on the clock: a ticket becomes late without a write (FRM-IT-03 §VIII "Penanda keterlambatan").

## Decision

1. **The worker is a fact of the ticket, not a role.** The validator takes a third input: the set of actor kinds of the caller (`requester`, `worker`, `it_admin`). A caller is a `worker` of a ticket when the person is its assignee and the session holds the IT Staff key as a real key. The `is_system` bypass is not a key. One helper `holdsItStaffKey(session)` reads it. The route gate still checks the role first (`requireRole("it_staff", "it_admin")`), so a Requester never reaches the service. The key of ADR 0015 (`status`, `assigned`) stays.
2. **One thread with a kind.** `ticket_replies` gets `kind`: `reply`, `question`, `solution`, `explanation`. T9, T12, and T13 post through the S3 post flow (multipart, file checks, storage, idempotency record), each on its own route, and insert one entry of their kind. A CHECK ties the kind to the sender role. Only a Requester `reply` can be deleted (S6 Q7, A5). The solution block of the detail reads the latest `solution` entry; no column holds it.
3. **The answer is a reply.** T10 is the S3 reply post of the Requester on a `waiting_requester` ticket. The same transaction moves the status and the target. It writes one change row of type `answered`, not `replied`. No separate route exists, because the FRM action is "Balas" and the Requester must not need a second control to answer.
4. **Working time grows in the ADR 0015 module.** `src/lib/working-time.ts` gets `addWorkingDays(from, days, isWorkingDay?)` and `shiftTarget(target, waitMs, isWorkingDay?)`. Both use the zone constant and the day predicate of ADR 0015. The S6 callers pass `workingDayPredicate(holidays)` of ADR 0017, built from one bounded read of the holiday dates (400 days), so a holiday is not a working day (user Q8). `addWorkingDays` follows FRM-IT-03 §VIII: the count starts on the first working day after the day of `from`, and the end keeps the time of day of `from`. `shiftTarget` adds the exact waiting time, then moves a non-working day to the next working day at the same time, the same step that `proposeTarget` uses. S10 reuses `addWorkingDays` and adds no copy.
5. **The grace moment is stored at the resolve.** `tickets.close_allowed_at` = `addWorkingDays(resolved_at, 5)`, written with `resolved_at` and cleared with it at T13. The close compares the clock with the stored value. A holiday added later does not move it.
6. **The mark is computed at the read.** `targetMark(ticket, now)` is a pure function of the status, the assignee, `target_at`, `resolved_at`, and the clock. It runs for each detail and each list row with one `now` per request. No column stores it, and no job updates it. The answer names it `target_mark`.
7. **The reader gate admits the IT Staff with an assignee scope.** The S5 reader gate gets the role IT Staff. The service scopes the IT Staff by `assignee_id`. Out of scope is 404, the same as a missing ticket.

## Consequences

- A person can hold two actor kinds on one ticket (an IT Admin who is the assignee). `allowed_actions` is the union of the rows of both kinds.
- S7 can count the "Perlu tanggapan" and "Perlu ditutup" numbers with the same helper and the same statuses. A count of late tickets must repeat the rule of `targetMark` in SQL. S12 decides that when it needs it; the rule stays one table in `flow.md`.
- S10 adds T11 and T15 on the same columns: it reads `waiting_since` and calls `addWorkingDays`. T15 closes without `resolved_at`, which the CHECK of `tickets` allows. T15 must clear `waiting_since` in the same `UPDATE` as the status, or the CHECK `tickets_waiting_since_status` refuses it (FRM-IT-03 §XV).
- A holiday added after a resolve does not move its `close_allowed_at`. The S6 `be` track needs `workingDayPredicate` from the S8 `be` track first.
- This ADR amends ADR 0015 decision 1 and ADR 0017 decision 3 ("`addWorkingDays` waits for S10"): S6 adds it, and S10 reuses it.
- The S3 reply flow gets one branch (the answer). Its tests for `in_progress` and `waiting_requester` change from 409 to 200.

## Rejected options

- **A role "worker" check by the derived role only.** It refuses an IT Admin assignee and leaves the S5 assignment of such a person without a use (S5 AC16). The user chose the assignee rule (Q2).
- **A separate table for questions, solutions, and explanations.** Two threads to merge and page, two file links, two idempotency records. The FRM keeps them as one comment table with a kind.
- **A grace moment computed at each read.** A holiday list of S8 would move the moment of tickets already resolved, against FRM-IT-03 §VIII.
- **A stored mark with a job that sets it.** A job every few minutes, a lag in the value, and a write on tickets that nobody changed. The FRM job for "Target terlewati" is a notification (S9), not the mark.

## Revisit when

- An IT Staff team needs a shared queue or a take action. FRM-IT-03 §XVII removes it ("Hapus tab Belum ditugaskan dan tindakan Ambil tiket"), so the worker stays the assignee.
- S12 needs to filter or count late tickets over all tickets. Then the mark rule moves into one SQL expression beside the function, with one agreement test.
- A business rule needs the time of the first start or the first assignment (S11 calendar). Then `started_at` or `assigned_at` become columns.
