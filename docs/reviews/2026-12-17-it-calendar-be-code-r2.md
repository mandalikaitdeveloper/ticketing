# CODE review r2: it-calendar, BE track (S11)

Reviewed commit: be293b1 (delta `61fe5b5..be293b1`, with `docs/reviews/2026-12-17-it-calendar-be-code-r1.md`)
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, new session
Author: claude:claude-sonnet-5-5 (BE executor)
Round: 2 of 5 (delta round)

Verdict: REVISE. One medium finding, one low.

## F1 (medium, API4:2023): the `created_at` bound assumes an order that no constraint gives

The filter `t.created_at < to_end` assumes that the history rows and `resolved_at` are never earlier than `created_at`. The schema holds no such constraint. A ticket with history before its `created_at` (a backfill, a manual repair) would drop out of the calendar without a sign. The new tests built every fixture after `created_at`, so they did not test the assumption.

Disposition: accepted. Checked in `schema.prisma` and the migrations: `created_at` and the history `created_at` both default to `now()`, and no CHECK or trigger orders them. A guaranteed lower bound needs a migration (an index or a constraint), and a BE session must not make one. Fix, test-first: RED run `/tmp/ticketing-waves/s11-be/r2fix-red.log` (the case "a ticket whose history precedes its created_at still shows" fails); the bound was removed; GREEN run `/tmp/ticketing-waves/s11-be/r2fix-green.log` (68 pass). The r1 F2 disposition changes to "accepted risk" with this evidence (N7, `/tmp/ticketing-waves/s11-be/n7-explain-output-final.txt`, 10 000 tickets and 30 000 history rows): 10.2 ms for a 42-day window and 12.5 ms for an old 42-day window, against the threshold of 100 ms. The work grows with the table and the age of the window. At the volume of data.md (under 300 tickets per month) the data of three years is 10 000 tickets. Follow-up for `ARC`: when the table is ten times larger, an index on `ticket_changes (type, created_at)` through a migration. The cap of 2 001 rows, the 62-day window, and the global rate limiter stay in force (API4:2023).

## F2 (low): the security evidence says 24 ms in F4 and 10.9 ms in F1

Disposition: accepted. F1 and F4 of the security evidence now state the final numbers (10.2 ms and 12.5 ms, "about 10 to 12 ms").

## Reviewer remarks without a finding

- The staff ceiling works at 1 000 and 1 001 rows. The reviewer saw no test for exactly 1 000. Added: "exactly 1 000 IT Staff are all listed and no warning is logged".
- The reviewer could not open the RED log of round 1. The record of round 1 now names the full path `/tmp/ticketing-waves/s11-be/r1fix-red.log`.

## Candidate lessons

1. A bound on a column is sound only when a constraint orders that column against the data it bounds. Without one, test the case where the order breaks, and prefer measuring the unbounded cost.

## Next

Round 3 reviews the delta `be293b1..<fix commit>`.
