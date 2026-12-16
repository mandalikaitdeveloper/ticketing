# CODE review r1: it-calendar, BE track (S11)

Reviewed commit: 61fe5b5 (diff base 005de12, the orchestrator merge at launch)
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, new session per slice
Author: claude:claude-sonnet-5-5 (BE executor)
Round: 1 of 5. Two slices (at most 10 files each): slice 1 production source (8 files), slice 2 tests, fixtures, and the security evidence (7 files).
Plan: docs/plans/2026-12-16-it-calendar.md (T7 to T11, T13)

## Slice 2: tests, fixtures, security evidence

Verdict: APPROVED. No finding.
Summary (reviewer): no open high or medium finding; the ACs of T7 to T11 are covered; fixtures, cleanup, and the security evidence match the code. The route test uses fixtures relative to today, and the reviewer judged it sound because the fixed dates are proven in the service test.

## Slice 1: production source

Verdict: REVISE. Two medium findings, one low.

### F1 (medium, BR11, S22 / API4): the IT Staff list is cut at 200

`listItStaff` used `take: 200`. BR11 and A4 say every person with the IT Staff key is listed.

Disposition: accepted in part. The cut was real and silent. A page or a cursor needs a contract change (`ARC`), which a BE session must not make, so the fix keeps one answer shape. The ceiling is now 1 000, far above any IT team. The read takes one extra row, and a cut writes a `logger.warn`, so a cut is never silent. The ceiling stays because D10 asks for a hard maximum on every read. Follow-up for `ARC` (T24): state the ceiling in `api.md` → Query rules.
Fix test-first: RED run `/tmp/ticketing-waves/s11-be/r1fix-red.log` (2 new cases fail); GREEN: `it-calendar.service.test.ts` cases "more than 200 IT Staff are all listed" and "at the ceiling of 1 000 the list is cut and a warning is logged".

### F2 (medium, S22 / API4, D09): the candidate query does unbounded work before `LIMIT`

The history aggregates ran for every ticket that matched the inner filter, and the inner filter for "Selesai" tickets had only a lower bound (`resolved_at >= from`). `ORDER BY` runs before `LIMIT`, so the limit did not bound the work. A window far in the past made the history lookups run for every ticket resolved since then.

Disposition: accepted in r1, then superseded in r2 (see `2026-12-17-it-calendar-be-code-r2.md`, F1): the `created_at` bound was removed because no constraint orders `created_at` before the history rows. The final disposition is "accepted risk": no guaranteed bound exists without a migration, the measured cost is 10 to 12 ms at 10 000 tickets, and an index is a decision of `ARC`. The text below is the r1 state.
Checked in the first EXPLAIN (`SubPlan` loops 667 and 1 466 on rows that the outer filter drops afterwards). R1 fix: the inner filter added `t.created_at < to_end`. A ticket cannot start before it exists, so `created_at` is a lower bound of the bar start and the bound drops no ticket that touches the window. The lookups now run only for tickets that were alive in the window.
Evidence (N7, `/tmp/ticketing-waves/s11-be/n7-explain-output-after-r1.txt`, 10 000 tickets and 30 000 history rows, realistic `created_at`): the 42-day window ran in 10.9 ms (2 133 tickets passed the inner filter); an old 42-day window (March 2026) ran in 5.0 ms with 1 000 history lookups, where the unbounded form scanned 8 000 finished tickets.
Fix test-first: RED run `r1fix-red.log` (the "created after the window" case fails); GREEN with the cases "a ticket cannot start before it exists" and "a ticket created before the window and resolved inside it still shows" (the second proves the bound does not cut a long bar). The fixtures now set `created_at` before the first history row, as a real ticket does.

### F3 (low, D09): `data.md` says one candidate query and one holiday query

`listEntries` also reads the person row first, so the read has three queries.

Disposition: accepted, no code change. `docs/modules/` is outside the BE write paths. The service comment already says three reads. Follow-up for `ARC` (T24): change `data.md` → Data rules to "one person read, one candidate query, one holiday query".

### Reviewer coverage block (copied)

N+1 found (F2); A06 found (F1); API4 found (F1, F2); every other OWASP row not found or n/a, with reasons as in the security evidence.

## Candidate lessons

1. A `LIMIT` after `ORDER BY` bounds the rows returned, not the rows computed. Bound the inner filter with a column that holds on every row (here `created_at`).
2. An options read with a fixed `take` cuts silently. Read one extra row and log when the ceiling is reached.

## Next

Round 2 reviews the delta `61fe5b5..<fix commit>` with this file.
