# QA final review r2 — ticket-multi-assignee

- Reviewed commit: `fa76a85` (delta from `9e552e4`)
- Reviewer: AGY 1.6.0, `gemini-4-neon-high`, `--mode plan --sandbox`, disposable worktree

## Reply

Verdict: APPROVED
Summary: Both round-1 medium findings (F1 on WB15 and F2 on BB4/Q5) and both low findings (F3 and F4) are fixed, and every test file, line number, and code pointer added in the delta matches the repository at `fa76a85` [Certain]. No high or medium defect is introduced by the delta; two minor low-severity precision nits remain for cleanup when recording this review round [Certain].

Findings:
- id: F1
  severity: low
  rule: docs/qa/README.md (White box testing), plan T25
  path: docs/qa/2026-12-18-ticket-multi-assignee.md:59-60
  evidence: WB15a (`:59`) cites `dashboard.service.ts:75–90`, which stops one line before the `HAVING` clause at `apps/api/src/modules/application/ticket/dashboard/dashboard.service.ts:91` that retains a former IT Staff helper in `readWorkload`. WB15b (`:60`) pairs `dashboard.service.ts:75–90` (`readWorkload`) with `dashboard.late.service.test.ts:27`, whereas `dashboard.late.service.test.ts:27` tests `readLate` (`dashboard.service.ts:111–121`) and `readWorkload`'s PIC-only `late_count` is tested at `dashboard.workload.service.test.ts:25` (`"AC104: a helper counts the open ticket in open_count and not in late_count; the PIC keeps both counts"`). [Certain]
  fix: Extend the `readWorkload` pointer to `dashboard.service.ts:75–92` on WB11/WB15a/WB15b, and add `dashboard.service.ts:111–121` (`readLate`) plus `dashboard.workload.service.test.ts:25` on WB15b.

- id: F2
  severity: low
  rule: plan T26
  path: docs/plans/2026-12-18-ticket-multi-assignee.md:155
  evidence: The `self-review QA` ledger row records `` `9e552e4` → this commit `` (unavoidable inside commit `fa76a85` itself), while T26 Verification expects `self-review QA` at a named SHA. [Certain]
  fix: Replace `this commit` on `self-review QA` with `fa76a85` in the next commit that records `review-QA final` r2.


## Dispositions (QA)

- F1, F2 (low) — accepted and fixed in this record commit (QA report pointers; ledger SHA).
