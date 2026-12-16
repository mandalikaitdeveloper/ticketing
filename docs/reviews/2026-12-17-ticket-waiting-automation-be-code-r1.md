# CODE review r1: ticket-waiting-automation, BE track (S10)

Reviewed commit: 55893fa (diff base c8b7fc6, the orchestrator merge at launch)
Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only, a new session per slice
Author: claude:claude-sonnet-5-5 (BE executor)
Round: 1 of 5. Plan: docs/plans/2026-12-16-ticket-waiting-automation.md (T7 to T17)

## How the round ran

First launch: 4 slices of at most 10 files. All four answered BLOCKED or gave a partial verdict, because the prompt asked for the whole module docs, six ADRs, and the plan. BLOCKED counts as unread (`.agents/prompt-review.md` rule 8). Slice 1 of that launch still returned one real finding (F1 below). Second launch: 5 slices with their tests (at most 8 files each) and a short required reading (AGENTS.md rules, ADR 0021, the slice files). The verdicts of the second launch are the record of this round, plus F1 of the first launch.

| Slice | Files | Verdict |
|---|---|---|
| p1 | `env.ts`, `queue.ts`, `clock.ts`, `worker.ts`, `.env.example` (copy), env, clock, and migration tests | APPROVED |
| p2 | holiday, target job, notification schema and service, reply service, event and offset tests | APPROVED |
| p3 | `ticket.service.ts`, `ticket.utils.ts`, the two docs, utils, read, queue, and schedule tests | REVISE: F2 (low) |
| p4 | `work.service.ts`, controller, route, close, route, list, and text tests | APPROVED |
| p5 | the three job files, the job and scheduler tests, the security evidence | REVISE: F3 (medium) |
| first launch, slice 1 | production source A | REVISE: F1 (medium) |

## Findings and dispositions

### F1 (medium, BR22, AB6): `TEST_CLOCK_AT` accepts an impossible calendar date

Scenario: `TEST_CLOCK_AT=2027-02-30T10:00:00Z` passes `Date.parse` and becomes 2 March. Checked in Bun: `2027-02-30` gives 1803981600000, `2027-01-11T24:00:00Z` also passes.
Disposition: accepted. The validator now matches the strict ISO form (offset with a colon, or `Z`) and checks the day against the calendar, the hour (at most 23), the minute, the second, and the offset parts. Fix test-first: RED run `/tmp/ticketing-waves/s10-be/r1fix2-red.log` (3 new cases fail: 30 Feb, 29 Feb 2027, hour 24); GREEN `r1fix2-green.log` (34 pass, with the leap day 2028-02-29, a millisecond value, and a negative offset accepted).

### F2 (low, docs): the ERD of `DATABASE.md` shows an actor for every change

Disposition: accepted. The relation is now `PERSON |o--o{ TICKET_CHANGE` with "null = Sistem, S10". Documentation only; no test.

### F3 (medium, BR9, T07): the reminder insert can follow an answer

Scenario: the job reads a `waiting_requester` ticket, the Requester answers and commits before the `INSERT ... SELECT` ends, and the statement still writes a reminder from its first snapshot. The Requester gets a reminder after the wait ended.
Disposition: accepted. The select now has `FOR UPDATE OF t`. An answer that holds the row lock commits first, and PostgreSQL rechecks the `WHERE` of the locked row, so the row drops out. Fix test-first: RED run `/tmp/ticketing-waves/s10-be/r1fix-red.log` (the new held-lock case fails); GREEN `r1fix-green.log` (19 pass in the job test).

## Reviewer coverage (copied)

Idempotency: not found (the version guards the close; the job is guarded by SQL and `dedupe_key`). Race conditions: found (F3). N+1: not found.

## Candidate lessons

1. A review prompt that lists the whole module docs, six ADRs, and the plan makes the reviewer answer BLOCKED at effort medium. Name only the rules, the decision, and the slice files, and say "BLOCKED only for an unreadable file".
2. `Date.parse` moves an impossible calendar date (30 Feb) to the next month in Bun. Check the parts of an operator-set instant by hand.
3. An `INSERT ... SELECT` that writes a notice from a ticket row needs `FOR UPDATE OF` on that row, or a concurrent answer can commit between the read and the write.
4. One slice of the first launch found a defect that the narrower second launch missed. Keep each verdict, also from a launch that other slices of it BLOCKED.

## Next

Round 2 reviews the delta `55893fa..<fix commit>` with this file.
