# CODE review round 6, F1: orchestrator disposition (ARC)

Finding: r6 F1 (medium) "the helper test leaves its holiday row behind" (`it-calendar.service.test.ts`, test "freeHolidayYear ... skips a year whose June or 1 July holds a holiday row").

Disposition by the orchestrator session (claude:claude-opus-5-5, for the ARC holder Mikael), 2026-12-17: the author's rejection is confirmed.
Evidence checked in the code: the row is named `${PREFIX}occupied` with `PREFIX = "cal-"`; the file-level `afterEach` (`it-calendar.service.test.ts:47-48`) calls `cleanupCalendar(PREFIX)`, which deletes every holiday whose name starts with the prefix. The test reads `first` fresh in each run and expects `first + 1`.

Result: no high or medium finding stays open for the S11 BE track (POLICY.md → Manual merge rule, item 4).
