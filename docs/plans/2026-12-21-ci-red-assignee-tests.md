# Plan: CI red after the assignee picker fix

Date: 2026-12-21 · Branch: `bugfix/ci-red-assignee-tests` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [ticket](../modules/ticket/README.md)

## Brief

- Goal: SOP Gate on `dev` fails since `571264a8`, so Promote skips and the assignee fix does not reach staging.
- Expected result: `backend-integration` and `frontend-ui` pass on `dev`; Promote copies `dev` to `staging`.
- Non-goals: no change to production source; no change to the assignee picker behavior.

## Design

- Symptom: SOP Gate run 50669873705 (push to `dev`, PR #199 merge). `backend-integration`: 7 `listAssignmentQueue`
  tests in `ticket.queue.service.test.ts` see extra rows (`Expected: 3`, `Received: 10`). `frontend-ui`: 5 tests in
  `work-lists.test.tsx` fail with `No "assignees" export is defined on the "@/features/ticket/ticket.service" mock`.
- Expected result: each test file leaves no rows behind (`backend-testing`); each mock covers the calls of the code under test.
- Backend root cause: `apps/api/src/test/ticket/ticket-assignees.route.test.ts:26` creates 2 departments, 5 persons,
  7 tickets, and 1 helper in `beforeAll`, and has no `afterAll`. The serial run executes it before
  `ticket.queue.service.test.ts`, whose assigned view then counts the 7 leaked tickets. Proven locally: the two files
  together give 7 fail; the queue file alone gives 34 pass.
- Frontend root cause: `571264a8` made `useTicketStaffOptions` (`apps/web/src/features/ticket/use.ticket.ts:37`) call
  `service.assignees` when the session has `ticket:assign` without `person:read`. The `adminKeys` of
  `work-lists.test.tsx:66` match that case, but the mock at line 24 exports only `list` and `assignments`.
- Fix: T1 adds an `afterAll` that deletes the rows of the assignee test (helper, tickets, persons, departments).
  T2 adds `assignees` to the mock and resolves it with an empty list in `setupQueue`.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | test | `apps/api/src/test/ticket/ticket-assignees.route.test.ts` | `backend-testing` | `cd apps/api && NODE_ENV=test bun test --serial --timeout 60000 src/test/ticket/ticket-assignees.route.test.ts src/test/ticket/ticket.queue.service.test.ts` (7 fail before, 0 fail after) | – |
| T2 | fe | FE | test | `apps/web/src/test/ticket/work/work-lists.test.tsx` | `frontend-testing` | `bun run --cwd apps/web test:ui src/test/ticket/work/work-lists.test.tsx` (5 fail before, 0 fail after) | – |

## Execution Context

- Plan approved: user, 2026-12-21 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:sonnet (subagent of this session; the user chose it at the Plan stop). Planning and direction: claude:opus (this session)
- Code reviewer: codex:gpt-6-luna medium
- Review cap: 5
- Finish: push + draft PR + CI check
- Team mode: team
- Positions: SA=n/a; ARC=n/a; BE=mikaeladityan; FE=mikaeladityan; QA=mikaeladityan

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| execute | T1 | claude:sonnet | 1082a03a → 7af75187 | `cd apps/api && NODE_ENV=test bun test --serial --timeout 60000 src/test/ticket/ticket-assignees.route.test.ts src/test/ticket/ticket.queue.service.test.ts` | 1 → 0 | 7 fail → 37 pass 0 fail; api gate green |
| execute | T2 | claude:sonnet | 7af75187 → 3b0057a2 | `bun run --cwd apps/web test:ui src/test/ticket/work/work-lists.test.tsx` | 1 → 0 | 5 failed → 6 passed 0 failed; web gate green (838 logic tests) |
| execute | T1 fix (L207) | claude:sonnet | fb45340c → 0d54d735 | `cd apps/api && NODE_ENV=test bun test --serial --timeout 60000 src/test/ticket/ticket-assignees.route.test.ts src/test/ticket/ticket.queue.service.test.ts` | 0 | 37 pass 0 fail; api gate green |
| self-review BE | T1 | claude:opus | 7af75187 → 0d54d735 | `backend-security-review` checklist on the own diff: test-only, no route, query, or secret change | 0 | no finding |
| self-review FE | T2 | claude:opus | 7af75187 → 3b0057a2 | `frontend-security-review` checklist on the own diff: test-only mock change | 0 | no finding |
| verify | all | claude:opus | 2ed8fe4b | backend-verify + frontend-verify + parity + security (see Record) | 0 | 3125 api pass; 838 + 765 web pass after one flaky rerun |

## Record

Bug: SOP Gate on `dev` red since `571264a8` (run 50669873705): `backend-integration` 7 fail in `ticket.queue.service.test.ts`, `frontend-ui` 5 fail in `work-lists.test.tsx`; Promote skipped, so the assignee fix (QA finding #3) did not reach staging.
Root cause: `ticket-assignees.route.test.ts` created 2 departments, 5 persons, 7 tickets, and 1 ticket helper in `beforeAll` with no cleanup; the serial run counted them in the assigned view. `work-lists.test.tsx` mocked `ticket.service` without `assignees`, which `useTicketStaffOptions` (`apps/web/src/features/ticket/use.ticket.ts:37`) calls for `ticket:assign` without `person:read` — evidence: local repro, the two backend files together 7 fail, the queue file alone 34 pass; vitest `No "assignees" export is defined on the mock`.
Fix: `afterAll` cleanup in one transaction (`7af75187`); `assignees` in the mock, resolved with `{ items: [] }` (`3b0057a2`).
Test: the existing failing tests are the reproduction — backend 7 fail → 37 pass 0 fail; frontend 5 failed → 6 passed. Follow-up `0d54d735` also deletes the SSO sessions of the file (L207).
Verification: on `2ed8fe4b`: `check:bun` ok; `apps/api gate` green; `apps/api test` 3125 pass 0 fail (171 files); `check-parity --strict` 0 error 0 warn; `apps/web gate` 838 pass; `apps/web test:ui` 765 pass (first run 1 fail in `ticket-edit-cancel-dialogs.test.tsx`, `Unable to find role="button" and name "Ubah"`; 3 isolated runs and a full rerun pass: flaky under load, not touched by this branch); `check:security` PASS (0 security scope).
Security: none — checked: test-only diff, no production source; `check:security` → `security-quality: PASS (3 changed files, 0 security scope(s))`.
Review: `docs/reviews/2026-12-21-ci-red-assignee-tests-code-branch-r1.md` (APPROVED at `fb45340c`, after one BLOCKED read) and `-r2.md` (APPROVED at `125c8a06`, delta with the L207 session cleanup)
Related risks: `571264a8` was pushed to `dev` without a PR, and its own SOP Gate run was cancelled, so the break surfaced only on the next merge.

QA report: n/a — Bug tier, test-only diff (`docs/qa/README.md` → When a report is required)

Lessons: L217 (a test file deletes every row it creates), L218 (CODEX_HOME of an Orca session can hold a stale Codex login)
