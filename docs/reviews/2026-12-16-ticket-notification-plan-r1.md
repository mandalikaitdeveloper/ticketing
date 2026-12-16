# Review: ticket-notification — PLAN r1

Reviewed commit: `3641ada` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `medium` (user roster 2026-12-16), `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), position ARC (Mikael) · Prompt: `/tmp/ticket-notification/review/plan-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Plan coverage is strong, but it misses the module’s required route-level checks for ticket-event notification writes. The retention job’s schedule also lacks a verification step.

Findings:
- id: F1
  severity: medium
  rule: -
  path: docs/plans/2026-12-16-ticket-notification.md:45-47
  evidence: T9–T11 verify notification writes with service tests. The module says each ticket-event call site needs a route-level test that asserts recipients (README:97; ADR 0018:27). The plan does not add or update those route tests.
  fix: Add route-level tests for the affected S2, S3, S5, and S6 actions, or explicitly map each required assertion to an existing route test and verify it in these tasks.
- id: F2
  severity: low
  rule: J09
  path: docs/plans/2026-12-16-ticket-notification.md:51
  evidence: T15 adds the retention scheduler, but its verification covers only the retention service. T14’s scheduler verification does not explicitly cover the separate retention scheduler’s fixed ID, daily pattern, or `Asia/Jakarta` timezone (flow.md:124).
  fix: Add a scheduler bootstrap check for the retention scheduler’s ID, pattern, and timezone.

Coverage: Checked the complete plan, notification README, UI/API/data/flow docs, ADR 0018, review prompt, backend-jobs skill, API test scripts, and the ticket-assignment plan structure. Compared task coverage, ownership, dependencies, contract details, test commands, endpoint behavior, jobs, Redis preconditions, and documented risks against the requested criteria.

Limitations: Read-only review at commit 3641ada. I did not run tests or gates, as instructed.
## Disposition

| Finding | Decision | Change |
|---|---|---|
| F1 (medium) | Accepted. README weak point 1 and ADR 0018 → Consequences ask for one route-level test per call site | T9, T10, and T11 each add a route test file that calls each event endpoint once through `app.request()` and asserts the recipient rows |
| F2 (low) | Accepted | T14 and T15 share `notification-schedulers.test.ts`; it checks the id, pattern, and `tz` of both schedulers against the be Redis instance only (N7) |

Candidate lessons: none new. The plan missed a test level that the module docs named; the existing rule L007 (map every rule to a Verification) covers it.
