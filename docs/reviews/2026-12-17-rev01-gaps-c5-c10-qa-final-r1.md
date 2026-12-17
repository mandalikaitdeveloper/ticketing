# QA final review r1: rev01-gaps-c5-c10

Reviewer: codex:gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Stage: CODE (QA final review, team mode). Reviewed commit: `2c453ce` (the QA report draft on `docs/qa-rev01-gaps-c5-c10`). Code under test: merge `fc77771` of PR #141 (`apps/` and `packages/` equal at `15f8245`). The author of the report is Claude Code; the code under test was built by another agent of the team, so the reviewer is of another model family than the builder. Spec: `/tmp/frm-wave1/qa-b/qa-final-spec-r1.md`.

Verdict: CHANGES_REQUESTED. The two report findings are low and fixed in the report. The three QA findings (Q1, Q2, Q3) were confirmed and stay open; they belong to BE and ARC, not to this report.

| ID | Severity | Path:line | Finding | Disposition |
|---|---|---|---|---|
| R1 | low | `docs/qa/2026-12-17-rev01-gaps-c5-c10.md:7` | The head commit of the report is `15f8245`, the review is bound to `2c453ce`. | Accepted. The header now says `15f8245` is the commit under test, the report commits sit on top, and round 1 ran on `2c453ce`. |
| R2 | low | `docs/qa/2026-12-17-rev01-gaps-c5-c10.md:91-95` | AC65 has no explicit permission case. | Accepted. BB29 now names AC65 (the edit uses the same route and gate); BB34 points to the gate of the detail read in BB46. |
| Q1 | medium | `apps/api/src/modules/application/ticket/ticket.service.ts:834-842` | Confirmed: the first `changeTicketType` answer says `type_category_locked: false`. Severity medium is fair. The fix (read the ticket again after the write, as `rejectTicket` does) is sound. No same-field problem in `changeTicketPriority`, `assignTicket`, or the other actions the reviewer read. | Stays open, owner BE. |
| Q2 | low | `apps/api/src/test/me/me.route.test.ts:96` | Confirmed: the null-division test has a person with no department, so it misses the linked-department branch. No test for the trim. | Stays open, owner BE. |
| Q3 | low | `docs/plans/2026-12-17-rev01-gaps-c5-c10.md:74-89` | Confirmed: the ledger has no `self-review SA`, `ARC`, `BE`, or `FE` row, and no `FE=n/a` row. | Stays open, owner ARC. |

Check lines of the reviewer: 2a AC65 permission case missing (R2, fixed); 2b source lines, migration, and test titles match; 2c Q1 reading, severity, and fix are sound; 2d no further defect and no missed late-predicate site; 2e counts match the evidence files; 2f no `self-review` ledger row exists; 2g style, no secret, sign-off pending.

Candidate lessons: a mutation answer must read history-derived fields after the history write (Q1). A Standard branch needs its `self-review` ledger rows (Q3).
