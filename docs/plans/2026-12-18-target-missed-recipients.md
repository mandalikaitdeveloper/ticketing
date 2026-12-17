# Plan: target missed recipients (D1)

Date: 2026-12-18 · Branch: `bugfix/target-missed-recipients` (flow §2.0) · Tier: Bug (no migration, no contract change) · Job: bugfix
Modules: `ticket/notification` (target job), tests of `ticket/dashboard` (AC27)

## Design

- Decision D1 (user, 2026-12-17; `docs/plans/2026-12-17-sa-decisions-rbac-rows.md`): the new assignee gets "Target missed" after a reassign. A person who becomes an IT Admin later gets none for an old target.
- Root cause: `notifyTargetMissed` reads the holders of `ticketing:ticket:assign` at every run. The dedupe key holds the recipient, so a new IT Admin has no row and gets one at the next run (BR5, BR8).
- Fix: the IT Admin branch of the statement adds a row only when no `target_missed` row with the same `dedupe_key` exists. The first run of a target writes the full set. The assignee branch has no guard. No new column or table.
- Known limit: the retention job can delete the rows of a target that is still late. The next run then writes the full set again for the current IT Admins. This was the behavior before the fix, so it is not changed here.
- Docs (ARC): `notification/flow.md` → Target job (`<` instead of `<=`, fixed set); status cells of notification BR8, AC42, AC43 and dashboard AC27.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | be | BE | service + test | `target-missed.service.ts`, `target-missed.service.test.ts` | bug-fix, backend-testing | BR5, BR8, AC43 | RED on an assertion, then `bun run --cwd apps/api test src/test/ticket/notification/target-missed.service.test.ts` | – |
| T2 | be | BE | tests | `target-missed.service.test.ts` (AC42), `dashboard.first-response.service.test.ts` (AC27) | backend-testing | AC42, AC27 | the two files pass (test only, no code change) | – |
| T3 | docs | ARC | module docs | `notification/flow.md`, `notification/README.md`, `ticket/dashboard/README.md` | module-documentation | – | rows re-read against the code | T1 |
| T4 | be | BE | hand-off | – | branch-finish | – | security check, CODE review (another model family), QA report, `backend-verify`; PR and `ci-ok` green | T1–T3 |

## Execution Context

- Plan approved: user, 2026-12-17, orchestrator session (pre-release autonomy). That message is the Plan stop.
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
| RED | T1 | claude:sonnet | 6bf9409 | `bun run --cwd apps/api test src/test/ticket/notification/target-missed.service.test.ts` | 1 | AC43 `expect(await notifyTargetMissed(NOW)).toBe(0)`, received 1 |
| T1, T2 | T1, T2 | claude:sonnet | 6bf9409 → (this commit) | the same file, the notification worker and scheduler tests, the dashboard first-response test | 0 | 46 pass, 0 fail |
