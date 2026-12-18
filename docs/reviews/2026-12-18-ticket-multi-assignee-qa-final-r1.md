# QA final review r1 — ticket-multi-assignee

- Reviewed commit: `9e552e4`
- Reviewer: AGY 1.6.0, `gemini-4-neon-high`, `--mode plan --sandbox`, disposable worktree; QA holder Mikael

## Reply

Verdict: REVISE
Summary: All 20 live API assertions in `/tmp/multi/bb-api.txt` match the QA report, zero high or medium findings remain open across all 14 review files, and no secrets or tokens appear in any evidence [Certain]. Two medium evidence inaccuracies block approval: WB15 claims `PASS` from a non-existent `"migration test (no backfill)"`, and BB4/Q5 falsely claim no automated test posts a helper reply with a file even though both route and service tests already exist and pass [Certain]. `self-review QA` is not yet in the plan ledger (expected after this round, not counted as a blocker) [Certain].

Findings:
- id: F1
  severity: medium
  rule: docs/qa/README.md (White box testing), plan T25
  path: docs/qa/2026-12-18-ticket-multi-assignee.md:58
  evidence: WB15 (`A17`) lists code location `"migration adds no rows"` (no `path:line`) and proving test `"migration test (no backfill)"`. Reading all 280 lines of `apps/api/src/test/migration/ticket-helpers.migration.test.ts` confirms no backfill/A17 test exists in that file (only trigger, key/index, enum, and `resetDatabase` tests). `apps/api/prisma/migrations/20261218150844_ticket_helpers/migration.sql:16-36` indeed adds no rows (DDL + triggers only), and existing service tests confirm tickets without `ticket_helpers` rows return `helpers: []` (e.g., `ticket.assign.service.test.ts:429`, `it-calendar.service.test.ts:75-87`). [Certain]
  fix: Update WB15 to cite `apps/api/prisma/migrations/20261218150844_ticket_helpers/migration.sql:16-36` (DDL only, no `INSERT` backfill) and actual existing tests proving tickets without `ticket_helpers` rows return `helpers: []` (for example `ticket.assign.service.test.ts:429` `"AC93: an absent helper_ids and an empty list store no row..."` and `it-calendar.service.test.ts:75` `"AC103: one entry per ticket..."`).

- id: F2
  severity: medium
  rule: docs/qa/README.md (Black box testing, Findings and result)
  path: docs/qa/2026-12-18-ticket-multi-assignee.md:23,79,87
  evidence: BB4 (`:23`) states `"A helper reply with a file is not tested (Q5)"`, and Q5 (`:79`) records an open BE finding claiming `"No test posts a helper reply with a file ... add one route case in a follow-up"`. Both a route test (`apps/api/src/test/ticket/reply/reply.route.test.ts:112-125`, `"AC96: a helper posts a reply with a file (201 in the shared schema); another IT Staff gets 404 and no row"`) and a service test (`apps/api/src/test/ticket/reply/reply.post.service.test.ts:664-674`, `"AC96: a helper posts a reply with a file: sender_role it_staff, the file is stored, the status stays, the version moves"`) already exist and upload `log.pdf`. Additionally, Q5 is placed before Q4 in the Findings table (`:79-80`), and the Sign-off checklist (`:87`) says `"Q1–Q4 are low and open"`, omitting Q5. [Certain]
  fix: Cite `reply.route.test.ts` (`"AC96: a helper posts a reply with a file..."`) and `reply.post.service.test.ts` (`"AC96: a helper posts a reply with a file..."`) in BB4, remove Q5 (or narrow it to a note in `Environment` that the local scratch server had no object storage while automated route and service tests cover file upload), and keep the Findings IDs and Sign-off list consistent.

- id: F3
  severity: low
  rule: docs/qa/README.md (White box testing), plan T25
  path: docs/qa/2026-12-18-ticket-multi-assignee.md:44-58
  evidence: Several White box rows have inaccurate code pointers or incomplete `path:line` / test-title / assumption coverage: (1) WB12 (`:55`) cites `helpersOfTickets (:305)` for history names, but `ticket.service.ts:305` is the assignment-queue helper lookup; history current-name resolution is `personIdsOf` and `withCurrentNames` at `apps/api/src/modules/application/ticket/ticket.service.ts:562-585` (called by `listTicketChanges` at `:591-635`). (2) WB11 (`:54`) cites `dashboard/dashboard.service.ts:64–74` (type + JSDoc comment) instead of the `readWorkload` SQL at `:75–90`, and omits `dashboard.late.service.test.ts:27` (`"AC104: a late ticket with helpers counts once..."`). (3) Plan T25 asks for one WB row per BR36–BR47 and A15–A18 with `path:line` and test title, whereas A16 and A18 appear only in `Note` on WB7 and WB11 without citing the A16 test titles (`dashboard.workload.service.test.ts:57`, `ticket.reprioritize.service.test.ts:147`), and WB1, WB4, WB6, and WB14 omit line numbers or full test titles. [Certain]
  fix: Fix WB12 to point to `ticket.service.ts:562-585` (`personIdsOf`/`withCurrentNames`), fix WB11 to `dashboard.service.ts:75-90` and include `dashboard.late.service.test.ts:27`, add dedicated WB rows (or explicit test titles) for A16 and A18, and fill in missing `path:line` and test titles on WB1, WB4, WB6, and WB14.

- id: F4
  severity: low
  rule: docs/team.md (Review rules), plan T5
  path: docs/plans/2026-12-18-ticket-multi-assignee.md:122
  evidence: The `self-review ARC` ledger row records `3ada85f → this commit` instead of a named output commit SHA (unlike `self-review SA` `5950a67`, `self-review BE` `e93ec1e → 5ee0187`, and `self-review FE` `a81c6e5 → de705fc`). `self-review QA` is not yet in the ledger (expected to be written after this review round). [Certain]
  fix: Replace `this commit` in `self-review ARC` with its committed plan SHA when adding the `self-review QA` ledger row at a named commit after this round.


## Dispositions (QA)

- F1 (medium) — accepted: WB15 cites the migration file and real tests; WB15a and WB15b add A16 and A18.
- F2 (medium) — accepted: the helper file-reply tests exist (`reply.route.test.ts:112`, `reply.post.service.test.ts:664`); BB4 cites them and Q5 is removed. My grep missed them.
- F3 (low) — accepted: WB1, WB11, WB12 pointers fixed.
- F4 (low) — accepted: self-review ARC names `956a807`; self-review QA added.
