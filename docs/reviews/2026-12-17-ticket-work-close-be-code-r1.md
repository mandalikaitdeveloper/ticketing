# CODE review r1: ticket-work-close, BE track (S6)

Stage: CODE (track `be`, Full tier)
Reviewer: codex gpt-6-luna, effort medium, read-only (`codex exec -s read-only`), a new session for each slice
Builder: claude:claude-sonnet-5-5
Diff base: 9e18669 (orchestrator merge at launch). The merge 5b132ae and the S8 commits it brought are excluded: `lib/working-time.ts` and its test are reviewed from 5b132ae (the S6 change only).
Reviewed commits: 3c283c4 (slices 2 and 3), 225ad1f (slices 1a and 1b; the source is the same as at 3c283c4, only `work.route.test.ts` changed)
Round: 1 of 5

## Slices

| Slice | Files | Reviewed SHA | Raw reply | Verdict |
|---|---|---|---|---|
| 1 (all source, 18 files) | production source and API docs | 3c283c4 | /tmp/ticketing-waves/s6-be/review-r1-s1.md | BLOCKED: the reviewer used two ADR names that do not exist and stopped with a partial read. Treated as unread (review-lessons: a BLOCKED reply is unread; fix the cause on the author side) |
| 1a (8 files) | `work.service.ts`, `work.schema.ts`, `ticket.utils.ts`, `ticket.service.ts`, `holiday-window.shared.ts`, `permission.ts`, `working-time.ts` (S6 part), `apps/api/docs` | 225ad1f | review-r1-s1a.md | REVISE (1 medium) |
| 1b (10 files) | `reply.service.ts`, `reply-record.shared.ts`, `session.shared.ts`, controllers, routes | 225ad1f | review-r1-s1b.md | REVISE (1 medium, the same finding) |
| 2 (tests A, 13 files) | migration, middleware, working-time, fixture, utils, list, queue, read, route, assign tests | 3c283c4 | review-r1-s2.md | APPROVED, no finding |
| 3 (tests B + evidence, 12 files) | reply tests, work tests, security evidence | 3c283c4 | review-r1-s3.md | REVISE (1 medium, 5 low) |

Fix for the BLOCKED slice: the next spec names the exact ADR paths (`0013-ticket-change-contract.md`, `0014-attachment-storage-and-delivery.md`, `0015-working-time-and-assignment-validator.md`, `0016-ticket-work-and-close.md`, `0017-holiday-calendar-date.md`), splits the source into two slices of 8 and 10 files, and says that a missing optional file is no reason for BLOCKED.

## Findings and dispositions

### Slices 1a and 1b (the same finding)

- **F1 (medium, S05, order of checks)**: `assertFileCount(files)` runs before the scope lookup, in `work.service.ts:272` (`postTextAction`) and `reply.service.ts:231` (`postReply`). A request with four files to a ticket out of scope would get 422 and not 404.
  **Disposition: rejected, with evidence.**
  1. The count check reads only the request: it has no input from the ticket. The answer is the same 422 for a missing ticket, a ticket of another assignee, and an own ticket. The new route test `AB16: four files give the same 422 for a missing ticket, a ticket of S2, and an own ticket` shows the three bodies are equal (code, message, details). So no existence oracle exists (S05 asks for the same body for missing and out-of-scope).
  2. The controller refuses more than 3 parts before any service call (`internal/multipart.shared.ts`, `rawFiles.length > TICKET_ATTACHMENT_MAX_FILES`), as S3 did since its approved CODE review (S3 api.md AC25: "the controller checks it first"). The service line is the second guard.
  3. flow.md → Order of checks step 7 fixes only that the file checks run before the first object reaches the storage (they do). AB16 asks for "422 ... before any write or storage".
  4. Moving the check after the scope read would change the approved S3 order for `postReply` and `createTicket`, which S6 must not change (plan: do not change S3 code except where a row names it).

### Slice 3

- **F1 (medium, T11)**: `work.route.test.ts` AC30/AC31 only checked that `target_at` moved forward. **Accepted, fixed in 225ad1f.** New route test `AC32 to AC35 at the route`: a wait of about 24 h from Friday 2099-01-02 16.00 WIB gives Monday 2099-01-05 16.00 WIB plus a drift under 5 minutes.
- **F2 (low)**: the cross-scope reply test checked only the status codes. **Accepted, fixed in 225ad1f.** It checks no reply, version 3, and no `replied` row.
- **F3 (low)**: AB8 authority parts were tested on `/resolve` only. **Accepted, fixed in 225ad1f.** New test `AB8: an authority part on request-info and reopen gives 422`, with no reply, no status change, and no put.
- **F4 (low)**: `take=10000` (AB16) was not in the worklist cases. **Accepted, fixed in 225ad1f** (added to the 422 list).
- **F5 (low)**: the evidence file claims more than this slice shows. **Rejected.** The claims name test files that exist in the repository (`ticket.route.test.ts`, `reply.route.test.ts`, `attachment.link.route.test.ts`) and are in slice 2 and slice 3 of this review; the reviewer limited itself to the diff of its slice (its own Limitations line says so).
- **F6 (low)**: `PAST` and `FUTURE` of the route test depend on the process clock. **Accepted, fixed in 225ad1f.** Fixed dates: `2020-01-08` and `2099-01-08`.

## Accepted risks (low, open)

None.

## Candidate lessons

- A BLOCKED reply from a reviewer that cannot find an ADR file: name the exact ADR paths in the spec (`ls docs/architecture`) and split the source into slices of at most 10 files. Covered by review-lessons already (name every source file; slices of at most 10 files); the first launch used about 18 files in one slice.
- A route test that needs "now" cannot freeze the clock: assert a window (the exact time plus a small drift) and put the exact cases in the service test.
