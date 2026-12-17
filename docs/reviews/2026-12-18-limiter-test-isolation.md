# Review — limiter test isolation (PR #162 CI blocker)

- Change: `apps/api/src/test/middleware/rate.limit.production.test.ts` clears the global limiter keys in `beforeEach` and `afterEach`; lesson L204.
- Author: orchestrator (Claude Opus 5.5). Reviewer: codex `gpt-6-luna`, effort medium, read-only.
- Cause: the preload flushes Redis once per run; `origin.production.test.ts` left 12 requests in the IP bucket; the CI file order put it first.
- Reproduction: `bun test --serial --randomize --seed=3|5` on the two files failed before the fix; seeds 1, 2, 3, 5 pass after it (7/7).
- API gate: exit 0 (conventions, arch, tsc).

| Round | Verdict | Findings |
|---|---|---|
| r1 | REVISE | F1 low: L204 sentences over the ASD-STE100 limits. Fixed. |
| r2 | APPROVED | None. |
