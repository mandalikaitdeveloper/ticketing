# CODE review r1 — qa-low-followups

- Reviewed commit: `d7a3453d90ab4a17bc60f7934c2cbc5ce1a38124`
- Reviewer: codex-cli 0.179.0, `gpt-6-luna`, effort `medium`, `codex exec -s read-only`; two slices, one bundle each; no `git` (L215)

## Reply, slice fe

Verdict: APPROVED
Summary: [Certain] The millisecond display covers distinct starts within one second. The split proposal cases each verify restoration of the stored finish and saving without `target_at`.

Findings:
- None.

Coverage: Bundle lines 1–150 and 151–310.
Limitations: Did not inspect the plan ledger, repository rules, or files outside the bundle. Did not run Git or tests.
## Reply, slice be

Verdict: REVISE
Summary: **[Likely]** T3 and T5 now exercise the boundary and live-row guard described. T4’s query-count assertion does not reliably prove the names are fetched in batches.

Findings:
- id: F1
  severity: medium
  rule: -
  path: apps/api/src/test/ticket/ticket.read.service.test.ts:202
  evidence: The assertion counts only SQL matching the exact `FROM "public"."persons" WHERE "public"."persons"."id" IN` shape and expects two matches. A batched implementation using a different query shape could fail this test, while per-row name reads that do not use this shape could go uncounted. The test therefore does not establish that every history row’s names came from a batched read.
  fix: Assert the relevant behavior while counting all person-name reads for the call, using a stable query signal that covers the supported read shapes.

Coverage: bundle-be.md lines 1–150 and 151–310.

Limitations: I did not run tests, inspect the plan’s mutation proofs, or make the optional repository claim check.
## Dispositions

- fe: APPROVED.
- be F1 (medium): accepted. `a141c520` counts every statement that reads `persons` (any shape) and expects three: the caller by sub, the actor relation, and one batched names read. It also asserts the current helper names. Mutation proof: one names read per row gives six and fails. The same commit fixes a typecheck error of the earlier assertion (`side?.assignee?.name` on `{}`), found by `apps/api gate`.
- Candidate lesson: none new; the typecheck error was caught by the gate before the push.
