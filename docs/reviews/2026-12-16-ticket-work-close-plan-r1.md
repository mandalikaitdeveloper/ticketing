# Review: ticket-work-close — PLAN r1

Reviewed commit: `c87ba36` · Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium` (roster 2026-12-16), `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), position ARC (Mikael) · Prompt: `/tmp/ticket-work-close/review/plan-r1.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Likely] AC1–AC70 and AB1–AB18 map to task verification, and the plan covers the documented scope. T15 may edit a file assigned to T16, but that path and the dependency are not explicit in the task table.

Findings:
- id: F1
  severity: medium
  rule: feature-plan Task rules 1; Ownership rules
  path: docs/plans/2026-12-16-ticket-work-close.md:51-52
  evidence: T15 says that if a needed S3 step exists only in `reply.service.ts`, it moves to `ticket/internal/` in the same commit. T15 does not list `reply.service.ts` in its Files, while T16 edits that file and does not depend on T15. Since Depends determines task order, T16 could run before T15’s conditional change.
  fix: List `reply.service.ts` among T15’s conditional files and make T16 depend on T15, or move the shared-step decision into a separate ordered task.

Coverage: Read the full plan and the ticket-work-close README, UI, API, data, and flow docs, plus ADR 0016. Checked acceptance and abuse-case mapping, ownership, contract hand-off, dependency order, verification, security and edge-case coverage, and the feature-plan checklist. Also read the review prompt, feature-plan skill, CLAUDE.md, and product context.  
Limitations: Did not run tests or gates, as instructed. Did not inspect implementation code because this is a PLAN review.
## Dispositions (author)

- F1 (medium): accepted. [Certain] T15 may move a shared step out of `reply.service.ts` (N4), and T16 edits the same file without an order on T15. The fix: T15 lists `reply.service.ts` and `ticket/internal/attachment.shared.ts` as conditional files; T16 depends on T15; the Ownership note names the writers of `reply.service.ts` in order. Fixed in the commit that adds this record.

Candidate lesson: none new. L039 and feature-plan Task rule 1 already cover it; the plan missed the conditional path.
