# Plan: node-env-fail-open

Date: 2026-12-17 · Branch: `bugfix/node-env-fail-open` · Tier: Bug (security trigger, run with the Standard gates) · Job: bugfix
Modules: [auth](../modules/auth/README.md)

## Brief

- Goal: a production host without `NODE_ENV` runs with the development bypasses (origin guard off, CORS open, rate limit blocking off, cookies not `secure`).
- Expected result: the API and the worker refuse to start when `NODE_ENV` is missing or not one of `development`, `test`, `production`. The origin guard never relaxes on a value that is not `development` or `test`.
- Non-goals: no change to `modules/auth/sso/` (the SSO track owns it). No change to the PRD rows (the ARC records job owns them). No new env variable. No CSRF token (decision 7: keep, no token).

## Design

- Source: `docs/prd/frm-it-03-rev01.md` §2 row 7 (user decision, 2026-12-17): fix the fail-open default first.
- Symptom: `apps/api/src/config/env.ts:49` sets `default: "development"`. A host without `NODE_ENV` gets `isDevelopment = true`.
- Effect on that host: `middleware/origin.ts:7` skips the origin guard, `app.ts:58` allows every CORS origin, and the global limiter relaxes (`app.ts:82-84`).
  Every `env.isProduction` read is false there: limiter blocking and logging (`app.ts:87-88`, `auth.route.ts:16-17`, `sso.route.ts:15`, `integration.routes.ts:15`), the `secure` cookie flag (`auth.shared.ts:13`, `sso.controller.ts:19`), and `allowInsecureRequests` (`sso.shared.ts:111`).
- Root cause: the default. One fix at the source closes all readers: remove the default, so a missing `NODE_ENV` stops the start (the same pattern as `REDIS_DB`, ADR 0011 item 9). `choices` already rejects other values.
- Second fix: `origin.ts:7` reads `process.env.NODE_ENV` raw. Change it to `env.NODE_ENV === "development" || env.NODE_ENV === "test"`, read at request time (the pattern of `rate.limit.ts:119`). Only the two known values relax the guard, and a test can flip the value.
- Local dev: `.env.example` sets `NODE_ENV=development`, so a `.env` copied from it works. An old `.env` without the line stops the start with an `envalid` message that names `NODE_ENV`.
- Tests: `bun run --cwd apps/api test` sets `NODE_ENV=test`. CI `backend-integration` and `backend-migration` set it. `backend-gate` runs `check:arch` (sets it in the script), conventions, and `tsc` (no env import). No `sop-gate.yml` change expected; T1 confirms with the gate run.
- Left alone, reported: `server.ts:16` (`!env.isDevelopment && !env.PASETO_LOCAL_KEY`) is dead code, because `env.ts` already validates the key. `sso.route.ts:15` reads `env.isProduction`; the fix above makes it determinate.
- Residual risk (not fixed here): an operator who sets `NODE_ENV=development` on a production host still gets the bypasses. A guard against it needs a decision on `DEPLOYMENT_STAGE` and goes to ARC.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | config | `apps/api/src/config/env.ts`, `apps/api/src/test/lib/env.defaults.test.ts` | `backend-testing` | `bun test --serial --timeout 60000 src/test/lib/env.defaults.test.ts` via `--cwd apps/api` (new test fails first: the child without `NODE_ENV` starts) | – |
| T2 | be | BE | middleware | `apps/api/src/middleware/origin.ts`, `apps/api/src/test/middleware/origin.test.ts` | `backend-auth` | `bun test --serial --timeout 60000 src/test/middleware/origin.test.ts` (production without an Origin header must return 403; fails first because the guard reads `process.env`) | T1 |
| T3 | be | BE | docs | `apps/api/.env.example`, `docs/modules/auth/api.md`, `docs/modules/auth/flow.md` (only if it names the default) | `module-documentation` | `bun test --serial src/test/lib/env.defaults.test.ts` (the `.env.example` test) and a read of the changed lines | T1, T2 |
| T4 | be | BE | gate | `docs/reviews/2026-12-17-node-env-fail-open-security.md` | `backend-security-review` | `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` prints PASS | T1–T3 |
| T5 | be | BE | review | `docs/reviews/2026-12-17-node-env-fail-open-code-r<N>.md` | `backend-code-review` | reviewer verdict `APPROVED` (cap 5) | T4 |
| T6 | docs | ARC | report | `/tmp/frm-wave1/a1/erp-report.md` (text only, not committed, not sent) | – | file exists and holds the issue text | – |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. A plan mini never goes to the `orchestrator`
- Main executor: claude:sonnet-5-5 (chosen by the user at the Plan stop)
- Code reviewer: codex:gpt-6-luna medium
- Review cap: 5
- Finish: push + draft PR + CI check (the wave 1 spec)
- Team mode: team
- Positions: SA=Mikael; ARC=Mikael; BE=Mikael; FE=Mikael; QA=out of scope for this track (spec names Ragel; `team:whoami` also lists QA for this git email; stop at any QA row)

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| security | T4 | claude:sonnet-5-5 | a5eccd5 → 210f131 | `bun run check:security -- --base a781edf --head HEAD` | 0 | `docs/reviews/2026-12-17-node-env-fail-open-security.md` |
| review-CODE | r1 | codex:gpt-6-luna | 766dcc2 | `codex exec -s read-only` | APPROVED, 0 high/medium open | `docs/reviews/2026-12-17-node-env-fail-open-code-branch-r1.md` |
| self-review BE | T1–T3 | claude:sonnet-5-5 | 1ae68b6 | origin and env tests green | 0 | this plan, Record |

## Record

Bug: a host without `NODE_ENV` runs in `development`: the origin guard is off, CORS is open to every origin, limiter blocking and the cookie `secure` flag are off.
Root cause: `NODE_ENV: str({ choices, default: "development" })` — evidence: `apps/api/src/config/env.ts:49` (base a781edf). `origin.ts:7` also read `process.env.NODE_ENV` raw.
Fix: remove the default so a missing value stops the start (`aac6330`); the origin guard reads `env.NODE_ENV` and relaxes only for `development` and `test` (`1e2d6c9`); docs and `.env.example` (`1ae68b6`).
Test: `env.defaults.test.ts` (missing, `""`, `staging`, `Production`: exit non-zero and name `NODE_ENV`) and `middleware/origin.test.ts` (production: no Origin 403, unlisted Origin 403, listed Origin 200; test and development: pass) — both failed before, pass after (`/tmp/frm-wave1/a1/t1-red.log`, `t2-red.log`, `t1-green.log`, `t2-green.log`).
Verification: affected tests green (see ledger); the full gate runs once on the final commit in `branch-finish`.
Security: `docs/reviews/2026-12-17-node-env-fail-open-security.md`: no must-fix finding; one residual risk (an explicit `NODE_ENV=development` on a production host). `check:security` PASS at `210f131`.
Review: `docs/reviews/2026-12-17-node-env-fail-open-code-branch-r1.md`: APPROVED at `766dcc2` (codex:gpt-6-luna medium), two low findings accepted and fixed in the security record
Related risks: explicit `NODE_ENV=development` on production (ARC decision); `server.ts:16` is dead code; ERP-FLAMBOYAN has the same default (report in `/tmp/frm-wave1/a1/erp-report.md`).

QA report: n/a — QA is out of scope for wave 1 track A1 (QA holder per the spec: Ragel).

Lessons: PENDING
