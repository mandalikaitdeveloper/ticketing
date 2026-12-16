# Review: ticket-roles-department — PLAN r2

Reviewed commit: `a78feed` (delta `7bc8974..a78feed`) · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low`, `codex exec -s read-only`
Author: Claude Code docs worker (`claude-sonnet-5-5`), position ARC; orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-roles-department/review/plan-r2.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] F2’s rejection is correct: feature-plan Task rules 2 requires non-strict parity before the BE merge and strict parity after it. F1’s proposed blocked-case handling still conflicts with the QA report’s required result format.

Findings:
- id: F1
  severity: medium
  rule: docs/qa/README.md:32-33, 60
  path: /Users/mandalika/Documents/Mandalika/ticketing-ticket-roles-department/docs/plans/2026-12-16-ticket-roles-department.md:105
  evidence: N11 introduces `Blocked (environment)` and says the user may accept each blocked case, but the QA guide permits only PASS or FAIL for case results and requires every BB and WB row to be PASS for a PASS report. It does not define how user acceptance changes a blocked row’s status.
  fix: Define a QA-report-compatible outcome for unavailable ERP access, including its effect on the report result, or make ERP access a prerequisite for completing QA without blocked rows.

Coverage: F1 not fixed; its environment prerequisite is clearer, but the blocked status is not defined by the QA guide. F2 rejection correct: Task rules 2 explicitly defer strict parity until after the BE merge; T25 now runs it. F3 fixed: T8 specifies the mutation and ledger evidence. F4 fixed: note 7 sets the PRD row to `Next: USER` before the start bundle. Checked the round-2 delta for additional defects; none found.
Limitations: Read-only review only. Did not run tests or inspect changes outside the supplied delta.
## Dispositions (author)

- F1 accepted and fixed in `f50c563`: the ERP prerequisite is a hard precondition of T27 (N11). Without it QA stops before T27 and reports an external blocker (`docs/ai-development-flow.md` §5). Every case stays PASS or FAIL (`docs/qa/README.md:32-33, 60`). The blocked status is removed.

Result: REVISE at `a78feed`; round 3 checks F1.
