# CODE review r3: bugfix/rev01-qa-fixes (whole branch, continuation)

Reviewer: codex:gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Reviewed commit: `09bf376` (whole branch `15f8245..09bf376`; delta since r2: `d716be7..09bf376`). Stage: CODE. Builder: claude:sonnet-5-5.
Verdict: APPROVED, 0 findings.

The reviewer checked the three continuation tasks (followups Q1, Q2, Q3):

- The origin test runs the real `app.ts` in a child with `NODE_ENV=production`, separates missing, unknown, and listed `Origin`, covers the CORS preflight, and uses only the test database and Redis of the run.
- The clock table covers 15 writer sites (14 `create`, one `createMany`) and 19 row types. Each case reads `created_at` against a test time 400 days ahead, so the real clock cannot pass by accident.
- The `.env.example` comment and the auth README deploy note match `env.ts` (`DEPLOYMENT_STAGE=production`, https). The claim that the repo has no deploy document is right.
- The ledger and the continuation report match the diff. The last security scan is at `44e651b`; later commits touch only the plan and the security record.

## Lesson candidates

- A mutation proof can survive when two checks give the same status (the missing-`Origin` check and the list check both give 403). Assert the message, or the mutation proves nothing (followups Q1, first run).
- The in-process origin test of the closed branch `bugfix/node-env-fail-open` could not work: the guard also reads `process.env.NODE_ENV`. A guard that reads two sources of `NODE_ENV` needs the child process.
