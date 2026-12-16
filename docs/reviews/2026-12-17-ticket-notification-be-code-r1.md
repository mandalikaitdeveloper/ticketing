# CODE review, round 1: ticket-notification, BE track (S9)

Stage: CODE. Track: `be` (tasks T7 to T16).
Reviewed commit: 446ea7c (diff base 9649e0e, the orchestrator merge at launch).
Builder: Claude Code (claude-sonnet-5-5). Reviewer: Codex CLI, `gpt-6-luna`, effort `medium`, read-only, a new session for each slice (roster of the launch message, 2026-12-17). Cap: 5 rounds.
Method: five slices of at most 10 files each (`.agents/prompt-review.md` rule 8). The slice 5 diff holds one added line in each of 17 existing test files.

## Verdicts

| Slice | Files | Verdict | Findings |
|---|---|---|---|
| 1 notification feature files and wiring | `notification.{schema,service,controller,route}.ts`, `app.routes.ts`, `config/queue.ts`, `r002-log-activity.ts`, `DATABASE.md`, `ERROR_HANDLING.md` | APPROVED | none |
| 2 jobs and worker registration | `jobs/*` (6 files), `worker.ts` | REVISE | F1 medium (rejected) |
| 3 call sites and the writer tests | `ticket.service.ts`, `reply.service.ts`, `work.service.ts`, 6 notification tests, `ticket.fixture.ts` | APPROVED | none |
| 4 other tests | work and bell and route tests, fixture, migration test, job tests | REVISE | F1 medium, F2 low, F3 low (all accepted) |
| 5 cleanup lines of 17 existing test files | one line each | APPROVED | none |

## Findings and dispositions

### Slice 2, F1 (medium, D12, D14, BR8): target job can write a row for a ticket that turns `waiting_requester` at the same moment

Reviewer evidence: the job reads an `in_progress` ticket with a past target while another transaction moves it to `waiting_requester` and commits. The statement then inserts from its snapshot.

Disposition: **rejected**.
- The statement runs on one consistent snapshot (`READ COMMITTED`, one statement). At that instant the ticket is `in_progress`, has an assignee, and the target is in the past. That is the exact BR8 condition, so the row is correct for that instant. A later commit does not make the fact false: the target did pass while the ticket was active.
- BR8 stops the target while the ticket waits. It does not undo a miss that already happened. flow.md → Target job: "`waiting_requester` not selected: the target stops while the ticket waits".
- The fix of the reviewer is a row lock on the selected tickets. A 5-minute job would then hold the row locks that every ticket action (S2, S3, S5, S6) needs, and would delay user actions for a spurious-looking row that is not wrong. D14 asks for a lock where two writers change the same invariant. Here the job writes only into `notifications`, and no ticket invariant depends on that row.
- The test of AC17 covers the status that exists before the run, which is the rule. A test of a status change inside the statement would need a pause inside one SQL statement, which no seam gives.
Round 2 asks the reviewer to confirm or contest this reasoning.

### Slice 4, F1 (medium, J03, J05, T07): no test calls the processors of the two workers

Disposition: **accepted, fixed**. New file `apps/api/src/test/ticket/notification/notification-workers.test.ts` (12 cases): the target and the retention processor, each with the lock free (rows written or deleted, lock released), the lock held by another run (skipped, nothing written, the other lock stays), an error (passed on for the BullMQ retry, lock released, no partial write, the retry then works), and an invalid payload (refused before any work, the lock never taken). The failures are real: the forced `notifications` insert trigger for the target job and a temporary `BEFORE DELETE` trigger for the retention job. No mock.

### Slice 4, F2 (low, T06): `clearTicketsOnly` and `cleanupNotifications` delete `storage_cleanup` with no prefix filter

Disposition: **accepted, fixed**. The notification tests upload no file, so both calls had no purpose. They are removed from `notification.fixture.ts`.

### Slice 4, F3 (low, T06): `.rejects.toThrow()` does not prove that the forced trigger caused the error

Disposition: **accepted, fixed**. The three forced-failure tests (`notification.request`, `notification.assignment`, `notification.work` service tests) now match `forced notifications failure`. The rollback checks stay.

## Candidate lessons

- A forced-failure test must match the error text of its trigger, or any earlier error passes it.
- A processor test needs the real lock path and a real database fault; a test of the scheduler bootstrap alone leaves the lock, retry, and payload code unproved.

## Verification after the fixes

`test src/test/ticket/notification/` 150 pass, 0 fail. `typecheck:heap` and `check:conventions` exit 0.
