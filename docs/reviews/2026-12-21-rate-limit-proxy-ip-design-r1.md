# Review: rate-limit-proxy-ip, DESIGN+PLAN, round 1

- Reviewer: Codex CLI, `gpt-6-luna`, effort medium, `-s read-only` (roster of the coordinator, 2026-12-21). Author: claude:sonnet.
- Reviewed commit: `a115da43`
- Verdict: REVISE

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | high | BR4 takes the right-most entry when every entry is trusted. The repo cannot prove that the peer appends the address it saw in every topology | Accepted. BR4 now returns the peer address; AC8, AB5, weak point 3a, ADR decision 3, and auth README BR14 changed. The A1 assumption is removed |
| F2 | medium | T8 names the directory `apps/api/src/test/auth/` for the device test | Accepted. The file is `apps/api/src/test/auth/auth.shared.device.test.ts`; T8 Verification names the three test files |
| F3 | medium | `Retry-After: 60` shows the window, not the block TTL | Accepted. T9 and AC14 add a check of the Redis block key TTL, with `SSO_RATE_LIMIT_BLOCK_SEC=7` as the proof that the value comes from the env |
| F4 | low | The reviewer's own note: the claim that `lib/` imports `config/env` is correct | No change needed |

Candidate lessons: none yet (F1 is a design trade-off, not a repeated mistake).
