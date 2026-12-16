# CODE review r5: it-calendar, BE track (S11)

Reviewed commit: c3e9502 (delta `4a437ff..c3e9502`, two test files, no production code)
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, new session
Author: claude:claude-sonnet-5-5 (BE executor)
Round: 5 of 5 (the cap)

Why this round: CI job `backend-integration` of PR #117 failed on two holiday tests of this slice. The key of `holidays` is the calendar date and the table has no owner, so another test file leaves rows in it. In the service test, `createMany` hit `holidays_pkey` (24 and 25 Dec 2026). In the route test, the answer held an extra holiday of 25 Dec 2026. The commit c3e9502 moved both tests to dates in 2098 and filtered the assertions by the name prefix. The CI log is at `/tmp/ticketing-waves/s11-be/ci-failed.log`; the failure did not reproduce on this machine, whose file order or leftovers differ.

Verdict: REVISE. One medium finding.

## F1 (medium, T): fixed dates in 2098 can still collide with a foreign row

The test inserts at fixed dates and deletes the foreign row by its date. A row of another file at the same date would fail `createMany`, and the `finally` would delete a row that the test did not insert.

Disposition: accepted. Fix: the fixture helper `freeHolidayYear()` returns the first year from 2098 whose June and 1 July hold no holiday row. Both tests take all their dates in that year, so an insert never meets a foreign key, and the date that `finally` deletes is one that was free before the test. A test proves the helper: with a row on 1 Jul of the first free year, the next call returns the following year. Run `/tmp/ticketing-waves/s11-be/r5fix-green.log`: `src/test/it-calendar/` 69 pass, 0 fail. The failing CI run is the RED of this fix.

## Loop state

The cap of 5 rounds is reached with REVISE. The author fixed the accepted finding. Round 6 (`scope: fix-only`, delta of the fix) may close the loop (`review-loop.md` step 7). A high or medium finding in round 6 goes to the user.

## Candidate lessons

1. A table keyed by a date or another natural key has no owner. A test that inserts into it picks a key that is free at that moment, and checks only its own rows by a name prefix.
2. A test order that differs between machines (macOS and the Linux runner) can hide a collision. When the full suite passes locally and fails in CI, read the CI log for the table that the failing test shares with other files.
