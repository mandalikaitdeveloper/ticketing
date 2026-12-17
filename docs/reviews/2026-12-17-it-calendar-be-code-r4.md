# CODE review r4: it-calendar, BE track (S11)

Reviewed commit: 4a437ff (delta `2af7050..4a437ff`, with the r3 record)
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, new session
Author: claude:claude-sonnet-5-5 (BE executor)
Round: 4 of 5 (small delta round)

Verdict: APPROVED. No finding.

Why a fourth round: after the APPROVED of round 3, two changes touched the reviewed files: the comment of the r3 low finding F3, and a test fix that the full API suite forced. In the full run the test "exactly 1 000 IT Staff are all listed and no warning is logged" failed, because the `logger.warn` spy counted 222 warnings of other tests of the same process. The fix counts only the call whose text contains "reached its ceiling". It passed alone and failed in the full suite, so only the full run showed it.

Summary (reviewer): the comment matches the measured 10.2 ms and 12.5 ms. The test fix still detects the warning at 1 001 rows and confirms that no ceiling warning appears at 1 000 rows.

## Candidate lessons

1. A spy on a shared logger counts the calls of every test in the process. Filter the calls by their text, or the test passes alone and fails in the full run.

## Loop result

Four rounds of the cap of five. Final verdict APPROVED on 4a437ff.
