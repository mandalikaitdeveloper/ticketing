# CODE review: logout blocked by CSP form-action, round 2

- Stage: CODE, delta after `docs/reviews/2026-12-21-logout-csp-form-action-code-r1.md` (REVISE at `e0b2f466`)
- Reviewed commit: `a5c2f119` (delta `e0b2f466..a5c2f119`) and the r1 record
- Input: the delta, the r1 record, `bun run --cwd apps/web gate` exit 0 (121 files, 862 tests), `bun run --cwd apps/web build` ok
- Reviewer: `codex:gpt-6-luna`, effort medium, `codex exec -s read-only`, `CODEX_HOME=~/.codex`

## Verdict

APPROVED, 0 findings. Both r1 findings are closed: `beforeunload` stops only the timer, the CSP violation listener stays, `fail()` removes both listeners, and the new test proves that a started navigation is not cut off.
