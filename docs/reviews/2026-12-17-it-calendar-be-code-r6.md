# CODE review r6: it-calendar, BE track (S11)

scope: fix-only (the closing round after the cap of 5, `review-loop.md` step 7)
Reviewed commit: a561cec (delta `c3e9502..a561cec`, the fixture and two test files, no production code)
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, new session
Author: claude:claude-sonnet-5-5 (BE executor)
Round: 6 (after the cap of 5)

Verdict: REVISE. One medium finding. The author rejected it with evidence (below). The loop did not end at an `APPROVED` verdict.

Summary (reviewer): `freeHolidayYear` avoids the dates that are occupied when it checks them, and the new holiday tests use dates within the checked range (round 5 F1 is fixed).

## F1 (medium, no rule): the helper test leaves its holiday row behind

Reviewer evidence: the test inserts a holiday on `${first}-07-01` and does not delete it, so a later run can find another first free year, and the expectation `first + 1` may fail.

Disposition: rejected, with evidence. The row is deleted. The test names it `${PREFIX}occupied` (`it-calendar.service.test.ts:259`, `PREFIX = "cal-"`). The file-level `afterEach` (`it-calendar.service.test.ts:47-48`) calls `cleanupCalendar(PREFIX)`, and that function runs `prisma.holiday.deleteMany({ where: { name: { startsWith: prefix } } })` (`it-calendar.fixture.ts:108`). The reviewer's list of files did not show the `afterEach`. The test is also relative: it reads `first` fresh and expects `first + 1`, and the preload truncates `holidays` before each run (`apps/api/src/test/setup.ts:19`), so no earlier run changes it.
No code change. No round 7 (the cap is spent; a medium finding in this round goes to the user by the loop rule). Decision requested from the orchestrator or the user: confirm the rejection, or ask for a `finally` delete in the helper test (a one-line, risk-free change).

## Loop result

Six rounds in all (cap 5, plus the fix-only round). Final source and tests were APPROVED in round 4 (4a437ff). Rounds 5 and 6 reviewed only the test-hardening that the CI run of PR #117 forced; round 5 F1 is fixed, round 6 F1 is rejected with evidence.

## Candidate lessons

1. Give the reviewer every file that a claim depends on. A hook in the same file (`afterEach`) decides whether a test leaves rows, so name it in the spec, not only the test body.
