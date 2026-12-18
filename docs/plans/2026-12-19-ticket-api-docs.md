# Plan: ticket api docs

Date: 2026-12-19 · Branch: `docs/ticket-api-docs` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-` (global API docs in `apps/api/docs/`)

## Brief

- Goal: `apps/api/docs/DATABASE.md` stops at slice S9, and the Postman collection has no ticket request. Both are open follow-ups of #183 and #193 (QA Q4 and scope notes).
- Expected result: `DATABASE.md` lists every Prisma model and enum of `apps/api/prisma/schema.prisma` with its current columns and constraints. The Postman collection has one request for every route under `/api/app/` that it lacks today, with the permission key and a valid example body.
- Non-goals: no code, schema, route, or test change. No Postman push to the cloud (`postman:push` needs a key and the user's go-ahead).

## Design

- `DATABASE.md`: update the ERD (add `PERSON_PERMISSION`, `TICKET_HELPER`, `NOTIFICATION`, `HOLIDAY`; the `TICKET` block gains the S6, S10, and #183 columns), the Models table (add `PersonPermission`, `TicketHelper`; fix the `Person` row after rbac; `Ticket` gains `planned_start_at` and its two CHECKs; `Category` seed list), and the Enums table (full value lists from `schema.prisma`, including `procurement`, the helper notification types, and the audience `helper`). Source of truth: `schema.prisma` and the migrations at dev `cd1c797`.
- Postman: add folders Ticket (Requester), Ticket assignment (IT Admin), Ticket work (IT Staff), Ticket replies, Ticket summary and dashboard, Notifications, IT calendar, Settings (departments, persons, categories, holidays, target defaults). One request per route of `app.routes.ts` and the route files; the description names the permission key from `requirePerm`. Example bodies follow the `@ticketing/shared` request schemas; multipart routes use `formdata`. New variables: `ticket_number`, `ticket_version`, `reply_id`, `attachment_id`, `category_id`, `department_slug`, `holiday_date`, `notification_id`, `person_id`.
- Check: a scratch script in `/tmp/api-docs/` compares every route of `apps/api/src/modules/application/**/*.route.ts` with the collection URLs and every Prisma model and enum with `DATABASE.md`. The script stays out of the repo.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `apps/api/docs/DATABASE.md` | `module-documentation`, `backend-database` | Scratch check: every `model` and `enum` of `schema.prisma` appears in `DATABASE.md`, and every enum value list equals the schema; `git diff --check` | – |
| T2 | docs | ARC | docs | `apps/api/docs/postman/ticketing.postman_collection.json` | `module-documentation`, `backend-endpoint` | `bun run --cwd apps/api postman:validate`; scratch check: every route under `/api/app/` has one request with the same method and path; each body parses with its shared request schema | T1 |
| T3 | docs | QA | hand-off | – | none (hand-off) | Ledger rows; `branch-finish` (docs job: no build or tests, flow testing policy) | T2 |

## Execution Context

- Plan approved: user, 2026-12-19 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: claude:sonnet (headless worker, `--max-budget-usd 30`), chosen by the user at the Plan stop
- Code reviewer: none (a `docs` job outside skills, agent docs, the flow, `docs/team.md`, `POLICY.md`, `.claude/`, `.gemini/`, and `scripts/`; flow §2.0)
- Review cap: –
- Finish: push + draft PR + CI check (as the last two runs)
- Team mode: team
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=Mikael

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| execute | T1 | claude:sonnet (ARC), cap USD 30 | `61ad418` → `8f40f52` | `/tmp/api-docs/docs.spec`; `bun /tmp/api-docs/check.ts`; `git diff --check` | 0 | 19 models and 13 enums match `schema.prisma`; enum value lists equal |
| execute | T2 | claude:sonnet (ARC) | `8f40f52` → `8ad2689` | same; `bun run --cwd apps/api postman:validate` | 0 | 65 routes under `/api/app/`, each once in the collection; 25 bodies and 19 queries parse with the shared schemas; JSON valid (67.4 KB) |
| verify | T1–T2 | claude:claude-opus-5-5 (orchestrator) | `8ad2689` | reran `check.ts`; mutation: removed the worklist request → `1 problems`, then restored (`git status` clean) | 0 | the checker fails when a route is missing |
| fix | T1 | claude:sonnet (ARC) | `8ad2689` → `c316615` | `/tmp/api-docs/fix.spec`; `check.ts`; `git diff --check` | 0 | ERD note: order rule only while `new` (Q10); `TicketHelper` writers include change priority |
| self-review QA | T3 | claude:claude-opus-5-5 (QA Mikael) | `c316615` | plan-mini checklist; docs-only job runs no build or tests (testing policy) | pass | no secret in the collection (variables empty); no code path changed |

## Record

QA report: n/a — documentation only; no endpoint, screen, or form change (`docs/qa/README.md`).

Lessons: none — no incident in this job (the checker caught no drift after the fix; the wording errors were found by review before the PR).
