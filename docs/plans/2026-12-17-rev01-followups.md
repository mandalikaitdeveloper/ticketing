# Plan: rev01-followups

Date: 2026-12-17 · Branch: `bugfix/rev01-followups` (flow §2.0) · Tier: Standard (Prisma migration, config change of the security posture, cross-module history clock)
Modules: [auth](../modules/auth/README.md), [ticket/automation](../modules/ticket/automation/README.md), [ticket/reply](../modules/ticket/reply/README.md)

## Change brief

The user decided the pending rows of `docs/prd/frm-it-03-rev01.md` → section 2 on 2026-12-17 (`docs/plans/2026-12-17-frm-rev01-decisions.md`). This branch builds the small follow-ups. RBAC through ERP (item 6) is a separate Full `feature/` branch.

| Item | Change | Rule | Why |
|---|---|---|---|
| 7 | `NODE_ENV` gets no default; the API and the worker refuse to start without it | auth BR11, AC7 | `apps/api/src/config/env.ts:49` defaults to `development`. Then `middleware/origin.ts:7` skips the origin guard and `app.ts:58` returns any CORS origin with credentials. A production server started without `NODE_ENV` has neither defense |
| 8 | Label `provider_error` → "ERP tidak dapat dihubungi. Coba lagi beberapa saat lagi." | auth ui.md (LG-07) | FRM §XII text. `apps/web/src/features/auth/auth.labels.ts:7` says "tidak bisa" |
| 1 | Every `ticket_changes` row gets `created_at` from `businessNow()` (the `now` of its service) | automation BR25, AC37; amends ADR 0021 decision 4 | `first_responded_at` uses the business clock (`reply.service.ts:228,309`) and the `assigned` row uses the database clock. Under `TEST_CLOCK_AT` the first-response card (DB-03), the calendar bars (`it-calendar.service.ts:109-110`), and the history (PR-10) mix two clocks |
| 2 | `ticket_attachments.uploader_id` (FK `persons`, required) with a backfill; the writers set it; the file delete checks it | reply BR31, AC68 | FRM §XIII; an explicit audit trail. The derived rule breaks silently if a new upload path appears |
| 3 | Measure `(status, updated_at)` with `EXPLAIN (ANALYZE)` on a seeded volume. Add the index only when the plan shows a sort or a scan that the index removes | – (record in `docs/modules/ticket/data.md`) | The Admin "Sudah ditugaskan" list (`ticket.service.ts:276-290`) and the Staff history tab (`work.service.ts:76-83`) filter by status and order by `updated_at` |

Codebase findings:
- History writers: 14 `tx.ticketChange.create` calls (`ticket.service.ts` 549, 570, 675, 734, 762, 821, 870, 921; `reply.service.ts` 192, 313; `work.service.ts` 177, 222, 275, 410) and one `createMany` (`work/jobs/ticket-waiting.service.ts:66`). Each service already has a `now` from `businessNow()`, except `reply.service.ts:97` (reply delete), which uses `new Date()` for `deleted_at`; its history row gets the business `now` too.
- No raw SQL inserts into `ticket_changes` (grep). Every writer is in the services above.
- `TicketAttachment` has no uploader column (`schema.prisma`, model `TicketAttachment`). The only writer is `ticket/internal/attachment.shared.ts`, called by create, reply, and work posts. The file delete is in `reply.service.ts` (owner check through the reply sender or the ticket requester).
- The latest migration is `20261216200000_ticket_waiting_automation`. The new one sorts after it (L138).
- `NODE_ENV` entry points (every file that loads `config/env.ts`): `src/server.ts`, `src/worker.ts`, `scripts/seed-integration-client.ts`, `scripts/verify-presign.ts`; `prisma.config.ts` loads only `dotenv`, not `env.ts`. The test scripts set `NODE_ENV=test` (`apps/api/package.json:18,19,24`), CI sets it (`sop-gate.yml:273,365`), and Bun loads `.env` (`apps/api/.env.example:11` has `NODE_ENV=development`) for `bun run dev`, `start`, `worker`, and both scripts. The repo has no Dockerfile; a deployment that sets no `NODE_ENV` and has no `.env` value now stops at the start (fail closed), which is the goal. T5 runs each entry point once without `NODE_ENV` (expects the start error) and once with `.env` (starts).
- `apps/web/src/test/auth/sso-result-pages.test.tsx:18` asserts the old label text.

Non-goals: RBAC through ERP (item 6); the envelope (item 5); C4–C10; any change in ERP-FLAMBOYAN (the user sends the report text).

## Per position

Hand-off order: SA → ARC → BE / FE → ARC (records) → QA.

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Mikael | T1–T2 | Docs delta committed; SA self-review | ARC (Mikael) |
| ARC | Mikael | T3–T4, T13–T14 | Start bundle approved; contract (migration) committed; records; draft PR | BE, FE (Mikael); after T14: QA |
| BE | Mikael | T5–T9 | `be` tasks in the ledger, affected tests and API typecheck green, security evidence | ARC (Mikael) |
| FE | Mikael | T10–T11 | Label and its test green, web typecheck green | ARC (Mikael) |
| QA | Ragel Listiyono | T15 | QA report `docs/qa/2026-12-17-rev01-followups.md` PASS. Mikael built both tracks, so Mikael does not run it (`docs/team.md` → Review rules item 4) | User (end stop) |

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | `docs/modules/auth/README.md` (BR11, AC7), `docs/modules/auth/ui.md`, `docs/modules/ticket/automation/README.md` (BR25, AC37), `docs/modules/ticket/reply/README.md` (BR31, AC68), `docs/modules/ticket/reply/data.md` | `module-documentation` | – | Each new BR has an AC with a negative or boundary case | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA` | T1 |
| T3 | docs | ARC | self-review | `docs/architecture/0021-ticket-waiting-automation.md` (Amendment section) | `feature-plan` | – | Ledger row `self-review ARC`; combined DESIGN+PLAN review by codex `APPROVED` before the start bundle | T2 |
| T4 | contract | ARC | migration | `apps/api/prisma/schema.prisma` (`TicketAttachment.uploader_id`, relation on `Person`), `apps/api/prisma/migrations/<ts>_ticket_attachment_uploader/migration.sql` (add nullable, backfill from `ticket_replies.sender_id` or `tickets.requester_id`, then `SET NOT NULL`, FK `ON DELETE RESTRICT`, index `(uploader_id)`) | `backend-database` | D01, D11 | `migrate dev --create-only` by this session, SQL reviewed (no `DROP`); `env DATABASE_URL=<dev> bunx prisma migrate deploy`; same for the test DB; `bunx prisma generate`; `bun run --cwd apps/api test:migration` (fails first): seed a create file and a reply file without an uploader; run the migration; check both values, zero null rows, the FK with `RESTRICT`, and the index `(uploader_id)`. The migration counts the rows that stay null after the backfill and raises an error with the count before `SET NOT NULL` | T3 |
| T5 | be | BE | config | `apps/api/src/config/env.ts`, `apps/api/src/test/lib/env.defaults.test.ts` (or a new config test) | `bug-fix`, `backend-security-review`, `backend-testing` | S03 | AC7: a test that loads the env module without `NODE_ENV` in a child process expects the start error (fails first); the origin-guard route test for production still passes. `bun run --cwd apps/api test src/test/lib src/test/middleware src/test/auth` green | T4 |
| T6 | be | BE | service | the 14 `ticketChange.create` sites and the `createMany` in `ticket-waiting.service.ts` (set `created_at: now`), `apps/api/src/test/ticket/clock-default.offset.test.ts` | `bug-fix`, `backend-testing` | A04 | AC37 route cases in the `TEST_CLOCK_AT` child process: a history row time, the first-response card, and a calendar bar start each equal the test time (fail first). One more case keeps an old history row written on the real clock (before the test time) and shows that the readers still return a valid result for it (no negative duration, bar inside the window) (N4). `bun run --cwd apps/api test src/test/ticket/clock-default.test.ts src/test/ticket src/test/it-calendar` green | T4 |
| T7 | be | BE | service | `apps/api/src/modules/application/ticket/internal/attachment.shared.ts`, `reply/reply.service.ts` (file delete owner check), their tests | `backend-testing`, `file-upload` | A04, S01 | AC68 service tests (fail first); the existing delete 404 cases still pass. `bun run --cwd apps/api test src/test/ticket` green | T4 |
| T8 | be | BE | measure | `/tmp/rev01-followups/explain.md` (scratch), `docs/modules/ticket/data.md` (Indexes note) | `backend-database` | D03 | Method N5. Record the exact SQL of both list queries (from Prisma query logging in a scratch client), the volume and the distribution, `ANALYZE`, and the plan, buffers, and median of 5 runs before and after a temporary index. Add a migration only when the median of a query drops by at least 30 % and by at least 5 ms; otherwise record "not added, measured" with the numbers | T4 |
| T9 | be | BE | self-review | `docs/reviews/2026-12-17-rev01-followups-be-security.md` | `backend-security-review` | – | `bun run --cwd apps/api typecheck`; affected tests; `check:security` PASS; ledger row `self-review BE` | T5–T8 |
| T10 | fe | FE | labels | `apps/web/src/features/auth/auth.labels.ts`, `apps/web/src/test/auth/sso-result-pages.test.tsx` | `bug-fix`, `frontend-testing` | – | The test expects the FRM text and fails first; then `bun run --cwd apps/web test:ui src/test/auth` (or the suite that holds it) green; `bun run --cwd apps/web typecheck` | T3 |
| T11 | fe | FE | self-review | `docs/reviews/2026-12-17-rev01-followups-fe-security.md` | `frontend-security-review` | – | Ledger row `self-review FE`; `check:security` PASS | T10 |
| T12 | be, fe | BE | hand-off | – | none (hand-off) | – | CODE review by codex (stage CODE, whole branch, cap 5) `APPROVED`; records in `docs/reviews/2026-12-17-rev01-followups-code-branch-r<n>.md` | T9, T11 |
| T13 | docs | ARC | records | module docs status of BR11, BR25, BR31; `docs/prd/frm-it-03-rev01.md` (items 1, 2, 3, 7, 8 done) | `module-documentation` | – | `bun run check:workflow` exit 0 | T12 |
| T14 | docs | ARC | hand-off | – | `branch-finish` | – | Full gate on the final commit (`backend-verify`, `frontend-verify`, `test:migration`), push, draft PR; hand-off comment to QA (Ragel Listiyono) | T13 |
| T15 | qa | QA | final review | `docs/qa/2026-12-17-rev01-followups.md` | none (QA checklist: docs/qa/README.md) | – | QA report PASS and sign-off; then the end stop | T14 |

Notes:
- N1: T6 passes `created_at: now` explicitly. The schema default `now()` stays for safety. No migration for this item.
- N2: T4 is the only schema change. The backfill is one `UPDATE ... FROM` per source (reply sender, then ticket requester), before `SET NOT NULL`. A row that stays null fails the migration on purpose.
- N4: BR25 covers the rows written after this change. Rows written before keep the real clock. In production the offset is 0, so old and new rows agree. On a test server QA sets `TEST_CLOCK_AT` later than the newest data, or starts from fresh data (`docs/prd/frm-it-03-rev01.md` → test clock notes). A test time earlier than stored history is not supported.
- N5: T8 seeds 50,000 tickets: statuses `new` 10 %, `in_progress` 30 %, `waiting_requester` 10 %, `resolved` 10 %, `closed` 30 %, `rejected` and `cancelled` 10 %; `updated_at` spread over 365 days; 20 IT Staff assignees. The Admin query runs with `status = in_progress` and without a status; the Staff query with one assignee and the history statuses.
- N6: `uploader_id` adds no new hold on `persons`. The uploader is always the reply sender or the ticket requester, and `ticket_replies.sender_id` and `tickets.requester_id` are already FKs with `RESTRICT` (`schema.prisma:314,423`). No person delete path exists in the code. ADR 0012 keeps the person retention job open; that job must skip persons with tickets, replies, or files.
- N3: T5 removes only the `NODE_ENV` default. The origin guard and CORS code do not change: with a required `NODE_ENV`, `development` is a choice, never an accident.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| contract | this session (ARC holder Mikael) | `bugfix/rev01-followups` | `apps/api/prisma/` | `apps/api/src/`, `apps/web/` |
| be | claude:sonnet (BE holder Mikael) | `bugfix/rev01-followups` | files of T5–T8, `apps/api/src/test/`, the BE security evidence, `docs/modules/ticket/data.md` (T8 note) | `apps/web/`, `packages/`, `apps/api/prisma/` |
| fe | claude:sonnet (FE holder Mikael) | `bugfix/rev01-followups` | files of T10, the FE security evidence | `apps/api/`, `packages/` |
| docs | this session (SA/ARC holder Mikael) | `bugfix/rev01-followups` | `docs/modules/`, `docs/architecture/0021-*.md`, `docs/prd/frm-it-03-rev01.md`, this plan | `apps/`, `packages/` |

The `be` and `fe` tracks share one worktree and run one after the other (BE first), so no two suites run on one test slot.

## Execution Context

- Plan approved: user, 2026-12-17 (start bundle: "Setuju, 1 = Full execution")
- Execution mode: 1
- Transport: inline
- Orchestrator: none
- Doc author: claude:claude-opus-5-5
- Doc reviewer: codex:gpt-6-luna, effort medium (read-only), stage DESIGN+PLAN (user, 2026-12-17)
- Main executor (contract): claude:claude-opus-5-5 (this session, ARC holder)
- Parallel executors: `be = claude:sonnet; fe = claude:sonnet` (user, 2026-12-17)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage CODE
- Review cap: 5
- Finish: push + draft PR; QA by Ragel Listiyono
- GitHub tracking: no
- Team mode: team (`origin/main`)
- Positions: `SA=Mikael; ARC=Mikael; BE=Mikael; FE=Mikael; QA=Ragel Listiyono`
- QA report: `docs/qa/2026-12-17-rev01-followups.md` (Ragel Listiyono)
- Contract SHA: `PENDING`
- Fork SHA: n/a (one worktree)
- Base commit: 0ee8859
- Environment per track: dev DB `ticketing_frm_gaps`, test DB `ticketing_frm_gaps_test`, `REDIS_DB` 6 (dev) and 7 (test), API port 4000

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | T2 | claude:claude-opus-5-5 | a781edf → 89bb1ef | re-read the delta rows | 0 | BR11/AC7, BR25/AC37, BR31/AC68 each with a negative or boundary case |
| self-review ARC | T3 | claude:claude-opus-5-5 | 89bb1ef | plan checklist; writer list checked by grep (14 creates, 1 createMany, no raw insert) | 0 | ADR 0021 amendment added |
| review-DESIGN+PLAN r1 | T3 | codex:gpt-6-luna medium | 89bb1ef | `codex exec -s read-only` | 0 | CHANGES REQUESTED, 2 high, 2 medium, 1 low; 4 accepted, 1 accepted in part (FK hold, evidence `schema.prisma:314,423`); `docs/reviews/2026-12-17-rev01-followups-design-r1.md` |
| review-DESIGN+PLAN r2 | T3 | codex:gpt-6-luna medium | r1 fixes | `codex exec -s read-only` | 0 | CHANGES REQUESTED, 1 medium (C1 notes vs BR25), fixed in 68066fc |
| review-DESIGN+PLAN r3 | T3 | codex:gpt-6-luna medium | 68066fc | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-rev01-followups-design-r3.md` |
| contract | T4 | claude:claude-opus-5-5 | c9c3f6f → ff521cc | `bunx prisma migrate dev --create-only`; SQL read (no DROP); `migrate deploy` dev and test; `bun run --cwd apps/api test:migration` (RED: 3 fail, column missing) | 0 | 161 pass, 0 fail; backfill, guard, FK RESTRICT, index checked; expected caller type errors at 3 files |
| build | T7 | claude:sonnet | ff521cc → 9e501c5 | `bun run --cwd apps/api test src/test/ticket src/test/setup.reset.test.ts` (RED: null `uploader_id` and the AC68 delete case) | 0 | 1521 pass, 0 fail; typecheck exit 0 |
| build | T5 | claude:sonnet | 9e501c5 → 93d34fc | `bun run --cwd apps/api test src/test/lib src/test/middleware src/test/auth` (RED: AC7 child start) | 0 | 513 pass; server, worker, and both scripts stop without `NODE_ENV`; server and worker start with `.env` |
| build | T6 | claude:sonnet | 93d34fc → 5f29a7b | `bun run --cwd apps/api test src/test/ticket/clock-default.test.ts src/test/ticket src/test/it-calendar` (RED: 3 of 4 AC37 cases) | 0 | 1580 pass, 0 fail; N4 old-row case passes |
| measure | T8 | claude:sonnet | 5f29a7b | `EXPLAIN (ANALYZE, BUFFERS)`, 50,000 tickets, median of 5 (`/tmp/rev01-followups/explain.md`) | 0 | Admin `in_progress` page 5.689 → 0.076 ms (rule met); other queries unchanged |
| contract | T8 | claude:claude-opus-5-5 | 5f29a7b → 6e9fc2e | migration `ticket_status_updated_index`; `test:migration` (RED: index missing) | 0 | 162 pass, 0 fail; `docs/modules/ticket/data.md` note with the numbers |
| security | T9 | claude:sonnet | 6e9fc2e → 3698554 | `backend-security-review`; `bun run check:security -- --base <merge-base> --head HEAD` | 0 | `docs/reviews/2026-12-17-rev01-followups-be-security.md` PASS; 0 high, 0 medium, 3 low accepted; scan PASS (32 files) |
| self-review BE | T9 | claude:sonnet | 3698554 → 55904ee | `bun run --cwd apps/api typecheck`; `bun run --cwd apps/api test src/test/ticket src/test/it-calendar src/test/lib src/test/middleware src/test/auth` | 0 | 2093 pass, 0 fail. Lesson candidate: without `NODE_ENV`, envalid skips `devDefault` (no lesson: one-time test setup note) |
| build | T9b | claude:sonnet | 55904ee → fbc4561 | `bun run --cwd apps/web typecheck` (RED: 3 errors in `apps/api` imports, also on main); `bun run --cwd apps/api typecheck`; `bun run --cwd apps/api test src/test/lib src/test/holiday` | 0 | web and API typecheck 0; 336 pass. Outside the plan's Files, approved by the plan owner (CI `frontend-gate` runs on this branch). Lesson L179 |
| build | T10 | claude:sonnet | fbc4561 → 03b3e7c | `bun run --cwd apps/web test:ui src/test/auth/sso-result-pages.test.tsx` (RED: 1 failed, 8 passed) | 0 | 9 passed; no other copy of the old text |
| self-review FE | T11 | claude:sonnet | 03b3e7c → ae6677a | `frontend-security-review`; `bun run check:security -- --base <merge-base> --head HEAD` | 0 | `docs/reviews/2026-12-17-rev01-followups-fe-security.md` PASS, no finding; scan PASS (35 files, 2 scopes) |
| review-CODE r1 | T12 | codex:gpt-6-luna medium | 2d68715 | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-rev01-followups-code-branch-r1.md` |
| hand-off BE, FE | T12 | claude:claude-opus-5-5 | 2d68715 | – | – | Tracks done; next ARC (Mikael, same session) |
| records | T13 | claude:claude-opus-5-5 | 2d68715 → this commit | `bun run check:workflow` | 0 | BR11, BR25, BR31 `implemented`; Rev.01 section 5 and C1 row updated |
| verify | T14 | claude:claude-opus-5-5 | b2c9656 | `check:bun`; `apps/api gate`; `apps/api test`; `apps/api test:migration`; `apps/web gate`; `apps/web test:ui`; `check-parity --strict`; `check:security`; `check:positions`; `check-commit-msg`; `lessons check` | 0 (all) | API 2517 pass, 0 fail (2543 tests); migration 162 pass; web gate 0; web UI 167 pass (33 files); parity 0 error; security PASS (40 files, 2 scopes); no web build (no route, config, or dependency change) |
| qa | T15 | Mikael + claude:claude-sonnet-5-5 | 15f8245 | `apps/api gate`; `apps/api test`; `apps/api test:migration`; `check-parity --strict`; web `sso-result-pages` test; black box BB1–BB25 (live API, test clock, own slot) | 0 (all commands) | `docs/qa/2026-12-17-rev01-followups.md`: FAIL, Q1 medium open (AC7 origin guard has no test), 2 low; API 2568 pass, 31 skip, 0 fail (2599 tests, 152 files); migration 165 pass |
| review-QA final r1 to r3 | T15 | codex:gpt-6-luna medium | 188e8b0, 56301c9, 16578fa | `codex exec -s read-only` (cap 5) | 0 | REVISE (6 low, 1 medium that confirms Q1), BLOCKED (WB check unfinished), APPROVED (WB1–WB15 checked); `docs/reviews/2026-12-17-rev01-followups-qa-final-r1.md` to `-r3.md` |
| qa | T15 (re-test) | Mikael + claude:claude-sonnet-5-5 | 2988db2 | `apps/api gate`; `apps/api test`; `apps/api test:migration`; `check-parity --strict`; `check:workflow`; black box BB4, BB5, BB16–BB20, BB26–BB30 (live API from a detached worktree of `origin/main`); mutation check of the `closed` writer | 0 (all commands) | `docs/qa/2026-12-17-rev01-followups.md`: PASS, Q1 to Q3 fixed in `9e90a69`, `f240f58`, `4846344`; API 2582 pass, 51 skip, 0 fail (2633 tests, 153 files); migration 165 pass |
| review-QA final r4, r5 | T15 (re-test) | codex:gpt-6-luna medium | uncommitted on 0fb5da6 | `codex exec -s read-only` (cap 5, used 5 with r1 to r3) | 0 | REVISE (1 medium: Findings text beside "fixed", accepted), APPROVED; `docs/reviews/2026-12-17-rev01-followups-qa-final-r4.md` and `-r5.md` |
