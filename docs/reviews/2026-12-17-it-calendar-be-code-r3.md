# CODE review r3: it-calendar, BE track (S11)

Reviewed commit: 2af7050 (delta `be293b1..2af7050`, with the records r1 and r2)
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, new session
Author: claude:claude-sonnet-5-5 (BE executor)
Round: 3 of 5 (delta round)

Verdict: APPROVED. One low finding.

Summary (reviewer): the `created_at` bound is removed and the backfill test covers the case that made it unsafe. The measured cost of 10.2 ms and 12.5 ms, the stated volume, the 62-day window, the cap of 2 001 rows, and the global rate limit support accepting the API4:2023 risk with a follow-up for `ARC`.

## F3 (low, API4:2023): a stale comment says "about 24 ms"

Disposition: accepted. The comment in `it-calendar.service.ts` (`candidateQuery`) now says "about 10 to 12 ms at 10 000 tickets (N7)". It is a comment change in the commit that holds this record. No new round (low findings never start a round).

## Accepted risks at the end of the loop

- The candidate query scans `tickets` and runs the two history lookups for every open ticket and every ticket resolved since `from`. The work grows with the table and the age of the window. Measured at 10 000 tickets: 10.2 ms and 12.5 ms (threshold 100 ms). Follow-up for `ARC` (data.md → Data rules): an index on `ticket_changes (type, created_at)` through a migration when the table is ten times larger.
- The IT Staff list has a ceiling of 1 000 with a logged warning. Paging would change the contract (`ARC`).
- `data.md` and `api.md` need three edits by `ARC` (T24): the read has three queries (person, candidates, holidays), the staff ceiling, and the two new error codes in `apps/api/docs/ERROR_HANDLING.md`.

## Loop result

Three rounds of the cap of five. Slice 2 (tests) was APPROVED in round 1 with no finding. The loop ends at this first `APPROVED` on the final source.
