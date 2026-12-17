# Plan: target default order

Date: 2026-12-17 · Branch: `feature/target-default-order` (flow §2.0) · Tier: Standard (contract change) · Job: feature
Modules: `ticket/assignment` (`target-default`), contract `packages/shared/src/ticket/target-default/`

## Design

- Rule (user, 2026-12-17): the default target hours keep the order `high` ≤ `medium` ≤ `low`. A save that breaks it gets 422 with an Indonesian message. Source: browser QA report F7.
- Docs: BR24, AC72 to AC76, A14 in `docs/modules/ticket/assignment/README.md`; the 422 case in `api.md`; the field message in `ui.md`.
- Contract: `RequestTargetDefaultSchema` gets a `superRefine`. One issue per broken pair: `high_hours` > `medium_hours` reports on `high_hours`; `medium_hours` > `low_hours` reports on `medium_hours`. Equal values pass.
- Service: no change. The PUT carries all three values (no partial update), so the schema holds the whole rule. The route validator runs it before the service.
- Existing data: the database CHECK holds only the range of each row. A broken order can exist from a save before BR24. `GET` returns the stored values. The proposal reads one priority only (`ticket.service.ts` `findUnique` by priority). Nothing reads two priorities together. A valid save repairs the data. No data migration (A14).
- FE follow-up (not built): the target default form on `feature/ticket-fe` shows the message on the field named by the 422 detail.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | contract | ARC | shared schema + test | `packages/shared/src/ticket/target-default/target-default.schema.ts`, `.schema.test.ts` | backend-endpoint | R-schema, boundary | RED on an assertion, then `bun test packages/shared/src/ticket/target-default`; `bun run --cwd packages/shared gate` | – |
| T2 | be | BE | route test | `apps/api/src/test/ticket/target-default/target-default.route.test.ts` | backend-testing | AC72 to AC76, AC29 | RED on an assertion, then `bun run --cwd apps/api test` for the file | T1 |
| T3 | be | BE | hand-off | – | branch-finish | – | security check, CODE review (another model family), QA report, `backend-verify`; PR and `ci-ok` green | T1, T2 |

## Execution Context

- Plan approved: user, 2026-12-17, orchestrator session (pre-release autonomy). That message is the Plan stop and the start bundle.
- Execution mode: 1 (Full execution)
- Transport: inline
- Main executor: claude:sonnet (this session)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only)
- Review cap: 5
- Finish: push + ready PR + CI check; the user merges
- Team mode: team (`origin/main`)
- Positions: SA, ARC, BE, FE, QA = Mikael (`bun run team:whoami`)

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
