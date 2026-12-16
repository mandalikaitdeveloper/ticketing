# CODE review round 1: ticket-holiday-category, BE track (S8)

Reviewed commit: d9692c0cc5585b6b70b0754adfa523350fe622e5
Base of the diff: a55e732 (orchestrator merge at launch; the S5 and S3 commits below it are not reviewed here)
Reviewer: Codex CLI, model gpt-6-luna, effort medium, read-only (`codex exec -s read-only`), new session for each slice
Builder: Claude Code, claude-sonnet-5-5
Slices: A = production code, `DATABASE.md`, and the security evidence (14 files, `/tmp/ticketing-waves/s8-be/review-d9692c0-A.diff`); B = tests (10 files, `review-d9692c0-B.diff`)

## Slice A: Verdict APPROVED

No finding. The reviewer checked holiday BR1 to BR14, AC1 to AC23, AB1 to AB6 and category BR1 to BR11, AC1 to AC21, AB1 to AB6, the three integrity classes, and the OWASP block. Limitation: it did not open the test files (slice B).

## Slice B: Verdict REVISE

### F1 (medium, T01) `ticket.suggestion.service.test.ts:158`. ACCEPTED, FIXED
Evidence of the reviewer: the AC14 test inserted the holidays with a Prisma helper and then only read `target_at`, so it never called the holiday add or the proposal.
Check: true. The plan row T11 names "a ticket assigned before the holidays keeps Fri 25 Dec 10:00 after 24–25 Dec are added".
Fix (test only): the holidays come from `addHolidays` with a fixed `now`; then `suggestTarget` for the same ticket gives Mon 28 Dec 10:00 while the stored `target_at` stays Fri 25 Dec 10:00.

### F2 (medium, T01) `category.service.test.ts:235`. ACCEPTED, FIXED
Evidence of the reviewer: AC11 did not check that the edit of the ticket keeps the inactive category as the current one.
Check: true. README category AC11 says "the edit of TKT-1 by its Requester still offers Jaringan as its current category". The edit rule is `editTicket` (S2 A7): the category may stay as it is, another category must be active.
Fix (test only): after the deactivation, `getTicket` shows `category` `{ id, name: "Jaringan", is_active: false }`; `editTicket` with the same `category_id` succeeds; `editTicket` with another inactive category gives 422.

### F3 (low, T01) `category.route.test.ts:336`. ACCEPTED, FIXED
Evidence of the reviewer: AC20 counted four UPDATE rows but checked the description of the first only.
Check: true.
Fix (test only): the test compares the exact description of the CREATE row and of all four UPDATE rows in order.

## Re-verification after the fixes

`bun run --cwd apps/api test src/test/category src/test/ticket/ticket.suggestion.service.test.ts` exit 0; `bun run --cwd apps/api typecheck:heap` exit 0. No production file changed in these fixes.

## Lesson candidates

1. A test that must prove "X does not change after Y" has to run Y through the service of the feature (not through a Prisma helper), or it cannot fail when Y breaks.
2. A README example that names a screen behavior (an edit form that keeps a current value) needs a check on the service that implements it, not only on the list read.
