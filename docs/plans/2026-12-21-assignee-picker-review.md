# Plan: assignee picker review

Date: 2026-12-21 · Branch: `bugfix/assignee-picker-review` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: `ticket/assignment`

## Brief

- Goal: review and repair `571264a` (`GET /api/app/tickets/assignees`, `ResponseTicketAssigneeListSchema`, the picker in `apps/web`). It reached `dev` by a direct push, without a PR, a CODE review, or security evidence. The `dev` run failed SECURITY QUALITY and cancelled `backend-integration`, `frontend-gate`, and `frontend-ui`.
- Decision: the user chose "review and repair" on 2026-12-21. The commit stays; this branch adds the review, the fixes, and the evidence.
- Non-goals: no change to the endpoint behavior. The QA low follow-ups (target-start Q2, Q3; multi-assignee Q3) wait until `dev` is green.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | test | `apps/api/src/test/ticket/ticket-assignees.route.test.ts` | `bug-fix`, `backend-testing` | The pair `ticket-assignees.route.test.ts` + `ticket.queue.service.test.ts` fails before (7 fail), passes after (37 pass); full API suite 0 fail | – |
| T2 | fe | FE | test | `apps/web/src/test/ticket/work/work-lists.test.tsx` | `bug-fix`, `frontend-testing` | The file fails before (5 fail: no `assignees` export on the mock), passes after (6 pass); `test:ui` 0 fail | – |
| T3 | all | QA | gates | `docs/reviews/2026-12-21-assignee-picker-security.md` | `backend-security-review`, `frontend-security-review` | `bun run check:security` PASS; CODE review by another model family | T1, T2 |

## Record

Bug report (`bug-fix` §8):

- Symptom: on `dev` `571264a`, SECURITY QUALITY failed ("Security evidence file is required"). Locally, `bun run --cwd apps/api test` gave 56 fail, and `test:ui` gave 5 fail in `work-lists.test.tsx`.
- Root cause 1 (API): `ticket-assignees.route.test.ts` creates 2 departments, 5 persons, and 7 tickets titled "Test" in `beforeAll` and never deletes them. The suite runs serially on one database, so later files (`ticket.queue.service.test.ts`, the notification jobs) count those rows. Fix: an `afterAll` deletes the helper rows, the tickets, the persons, and the departments of the file.
- Root cause 2 (web): the queue filter now calls `service.assignees` when the caller holds `ticket:assign` without `person:read`. The mock of `@/features/ticket/ticket.service` in `work-lists.test.tsx` had no `assignees` export. Fix: add it and resolve it with an empty list.
- Security: no high or medium finding (`docs/reviews/2026-12-21-assignee-picker-security.md`). Low L1 (Postman gap) stays open. L3 (cap of 100) is accepted by the user.

## Execution Context

- Plan approved: user, 2026-12-21 (answer "Review lalu perbaiki")
- Execution mode: 1 · Transport: inline · Main executor: claude:claude-opus-5-5 (this session)
- Code reviewer: codex:gpt-6-luna, effort medium, read-only (user, 2026-12-21)
- Finish: push + PR to `dev`
- Team mode: team · Positions: SA=n/a; ARC=Mikael; BE=Mikael; FE=Mikael; QA=Mikael

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| baseline | – | claude:claude-opus-5-5 | `571264a` | API gate; API test; web gate; `test:ui` | 0; 1; 0; 1 | API 56 fail (fixture leak); UI 5 fail (mock); gates green |
| execute | T1, T2 | claude:claude-opus-5-5 (BE, FE Mikael) | `571264a` → this commit | API test; `test:ui`; `check-parity --strict` | 0 | API 3125 pass, 0 fail; UI 765 pass; parity 0 error |
| review r1 | T3 | codex:gpt-6-luna medium | `9c7a820` | `codex exec -s read-only`, 3 slices | 0 | first attempt BLOCKED x3 (truncated reads, L004); rerun with one bundle per slice: be REVISE, fe-src REVISE (same cap of 100), fe-test APPROVED; cap accepted by the user |
| review r2 | T3 | codex:gpt-6-luna medium | `c2ea3a2` | `codex exec -s read-only`, delta | 0 | APPROVED |

Lessons: none — T06 (scoped cleanup) and `POLICY.md` (no direct push to `dev`) already hold both rules. The missing guard is branch protection on `dev`, which only the owner `mandalikaitdeveloper` can set.
