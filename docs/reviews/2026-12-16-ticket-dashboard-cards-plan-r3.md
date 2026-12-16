# Review: ticket-dashboard-cards — PLAN r3 (scope-limited, lock check results)

Reviewed commit: `52e5063` (delta `711c016..52e5063`) · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `medium`, `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), inline, position ARC (Mikael) · Prompt: `/tmp/ticket-dashboard-cards/review/plan-r3.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] Checks 1–3 match the cited contract evidence. The delta leaves one contradiction in N1 and does not define a reliable RED method for T7.

Findings:
- id: F1
  severity: medium
  rule: -
  path: docs/plans/2026-12-16-ticket-dashboard-cards.md:79
  evidence: N1 says checks 3 and 4 change T7 “(function),” although N6 and T7 specify that S12 writes no function. `dashboard/flow.md` also retains the pre-lock check wording that S6 may define `isTicketLate` or no function.
  fix: Update N1 to say check 4 changes T7’s agreement test, and mark the old check wording in `dashboard/flow.md` as superseded by the recorded result.
- id: F2
  severity: medium
  rule: L009
  path: docs/plans/2026-12-16-ticket-dashboard-cards.md:44
  evidence: T7’s RED instruction says to remove `in_progress` from a “local copy” of the constant, but does not state that the test uses that mutated copy. If it uses the production constant, mutating an unused copy will not make the test fail.
  fix: Specify a mutation that the test actually exercises, such as temporarily changing the production constant, then restoring it; or use a test seam that lets the assertion consume the mutated value.

Coverage: [Certain] Checked the lock results against the Prisma model, S9 migration, S6 work flow and data rules, ADR 0016, and S6 plan placement of `targetMark`. Checked BR3 and the late SQL predicate, T7 ownership, paths, RED method and verification, and the plan’s ownership table for missing or out-of-scope writes.
Limitations: [Certain] No tests or commands that modify files were run. I reviewed the stated delta and evidence files only.
## Dispositions (author)

Fixed in `e451a6c`:

- F1 (medium) — accepted. N1 now says check 4 changes the T7 agreement test. `flow.md` marks the pre-lock wording of check 4 as superseded by the recorded result.
- F2 (medium) — accepted. The constant lives in `packages/shared`, an `ARC` path (`docs/team.md` → Path ownership), so BE cannot mutate it. T7 now mutates the `in_progress` row of `targetMark` in `ticket.utils.ts` (a BE path the test exercises), sees the test fail, and restores the file to an empty diff before the commit (L009).

Candidate lessons: F2 — a mutation for RED must hit code that the test calls; a copy does not count. Covered by L009 as written ("break the code once"); no new lesson.
