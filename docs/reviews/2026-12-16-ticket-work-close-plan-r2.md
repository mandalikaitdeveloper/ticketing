# Review: ticket-work-close — PLAN r2

Reviewed commit: `b2a235b` · Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium` (roster 2026-12-16), `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), position ARC (Mikael) · Prompt: `/tmp/ticket-work-close/review/plan-r2.spec.txt` · Delta: `c87ba36..b2a235b`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] F1 is fixed: T15 lists the conditional `reply.service.ts` change, and T16 depends on T15. The full-plan re-check found one additional medium gap outside the delta: the lock’s migration-diff check cannot prove parity for the new `ticket/work/` backend leaf.

Findings:
- id: F2
  severity: medium
  rule: N4; `scripts/parity/module-parity.ts`
  path: docs/plans/2026-12-16-ticket-work-close.md:40
  evidence: T4 runs `bun run check:parity` before the backend and frontend merges, when the new backend leaf has no `work.route.ts`; it only allows the strict run to wait for the merges. T17 and T27 run non-strict parity, and T30 runs strict parity. Since the parity rule maps the new `ticket/work/` leaf to a frontend feature folder and requires a backend `*.route.ts`, T4 does not validate that the locked contract’s new leaf has its required route file.
  fix: Add an explicit parity check after T17 creates `work.route.ts`, or state that T30’s strict parity run is the required verification for the new leaf and record its result.
- id: F1
  severity: medium
  rule: feature-plan Task rules 1; Ownership rules
  path: docs/plans/2026-12-16-ticket-work-close.md:51-52
  evidence: Fixed in this revision. T15 lists `reply.service.ts` as a conditional file, T16 depends on T15, and the ownership note records their order.
  fix: —

Coverage: Checked the round 1 record and rules, the full plan, the delta, and relevant API, migration, parity, and QA requirements. Re-checked T4, N2 and first owning tasks, BE/FE dependencies, multipart dialogs, idempotency and race/failure coverage, gates, parity, QA, and the ERP prerequisite.  
Limitations: Read-only review only. Did not run tests, gates, or inspect implementation behavior.
## Dispositions (author)

- F1: confirmed fixed by the reviewer.
- F2 (medium, outside delta): accepted as a clarification. [Certain] The contract lock may not register a route or a stub handler (`docs/ai-development-flow.md` §6.2; `feature-plan` Task rule 2), so T4 cannot prove the pair of the new leaf, and the plan keeps that. The fix: T17 records the non-strict parity output that names the backend leaf `ticket/work/` with `work.route.ts`; N4 says that T17 and T27 record the two halves and that the strict run of T30, after both merges, is the required proof with exit 0. Fixed in the commit that adds this record.

Candidate lesson: none. L135 already puts the strict parity run after the merges.
