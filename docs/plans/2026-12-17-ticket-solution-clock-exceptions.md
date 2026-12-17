# Plan: ticket-solution-clock-exceptions

Date: 2026-12-17 · Branch: `bugfix/ticket-history-clock-uploader` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [ticket work](../modules/ticket/work/README.md), [ticket automation](../modules/ticket/automation/README.md), [ticket reply](../modules/ticket/reply/README.md)

Based on `main` at `eae88bf`. This plan replaces an earlier plan of this branch. PR #133 (`bugfix/rev01-followups`) now holds decision #1 (business clock for `ticket_changes`), #2 (`uploader_id`), #3 (the index), and the ADR 0021 amendment. This branch keeps gap C4, QA findings Q4 and Q5, and the two low findings F1 and F2 of `docs/reviews/2026-12-17-rev01-followups-code-branch-r2.md`.

## Brief

- Goal: close C4 (a stale solution shows after a close without response), Q4 (four routes have no test under the test clock), Q5 and F1 (the real-clock sites are not named in ADR 0021), and F2 (three status lines say less than the build state).
- Expected result: a ticket closed without response shows no solution. Four route cases fail when their handler reads `new Date()`. ADR 0021 names every real-clock exception with its reason. The module status lines and the PRD rows match the build state.
- Non-goals: no migration, no `@ticketing/shared` change, no new endpoint, no web change. No change to the `ticket_changes` clock, `uploader_id`, or the index (PR #133). No file of `bugfix/sso-callback-log-redaction` (`app.ts`, `request.logger.ts`, `lib/document-file.ts`).

## Design

Bug tier: no Standard trigger (no schema, contract, endpoint, permission, transaction, queue, or cross-module change).

**C4 symptom.** Resolve, reopen, request info, then close without response: the detail still shows the old solution in `solution`. Expected result: `solution` is null. Source: gap C4 (`docs/prd/frm-it-03-rev01.md` §3.4), work BR16 and AC39 (the block goes after "Masih bermasalah"), and the QA report finding.
**Root cause.** `solutionOf` (`apps/api/src/modules/application/ticket/ticket.service.ts:93-97`) shows the latest `solution` reply whenever the status is `resolved` or `closed`. Reopen clears `resolved_at` (`work.service.ts:406`). Close without response leaves it null (`work.service.ts:266-272`, the wait needs a reopen first). The ticket ends `closed`, so the old solution passes the status test. [Certain] by the code path; the RED test proves it.
**Fix.** Show the solution only while `resolved_at` is set (CHECK `tickets_resolved_status`: `resolved` needs it; a normal close keeps it). One condition in `solutionOf`. The work docs (BR16, A4, `api.md`, `ui.md`) get the same rule.

**Q4.** Four cases in `clock-default.offset.test.ts` (child process, test clock 400 days ahead), through `app.request`: `priority-counts` and `category-counts` check `generated_at` against the test time; `workload` checks `late_count` of an IT Staff for a target between the two times; `first-response` checks a ticket first answered 1 day before the test time. RED proof per case: put `new Date()` in the handler in a scratch copy, see the case fail, restore.

**Q5 and F1, decision per site: BR22 requires no move.** The test clock moves the decisions of the ticket rules. A row mark beside a real `created_at`, and a comparison with an external real time, keep the real clock.

| Site | Decision | Reason |
|---|---|---|
| `reply.service.ts:97` (reply `deleted_at`), `:135` (attachment `deleted_at`) | Exception | An audit mark that no read compares with "now". The same row has `created_at` with the database default (real). A business `deleted_at` would stand 400 days after its own `created_at`. The history row of the removal already uses the business clock (#133) |
| `reply.service.ts:173` (link `expires_at`) | Exception (already "links" in decision 4) | The S3 signature of the link counts real time. The stored `expires_at` must match it |
| `notification.service.ts:143`, `:155` (`seen_at`, `read_at`) | Exception | Written beside `notifications.created_at` (real). Only `IS NULL` checks read them. The marks of one row stay on one clock |
| `notification-retention.service.ts:16` (default `now`) | Exception, hard | It compares `created_at` (real). With a business clock ahead, the cutoff passes every real row and a test server purges the whole bell. A test pins it |
| `attachment-cleanup.service.ts:89` (sweep cutoff) | Exception, hard | The object age comes from the S3 listing (real). With a business clock ahead, an upload in flight looks old and becomes an `orphan_upload` row, then a deletion |

Each site gets one comment `Real clock on purpose (ADR 0021, Amendment 2026-12-17, exceptions)`; no behavior change. The ADR amendment of #133 is extended by an "Exceptions" paragraph with this table. It also records the risk that the `created_at` defaults of replies, attachments, and notifications keep the real clock, so a screen that shows a thread and the history can show two clocks under a test time (user decision 2026-12-17: keep).

**F2.** `docs/prd/README.md` → Status values: `built` needs every track merged; `implemented` needs the merge plus a QA PASS. The backend of S3 and S10 is merged on `main` (`a7aae26`, `0ff5d71`); the web app has no ticket feature (`apps/web/src/features` holds `activity-log`, `auth`, `integration-client`, `me`). So the true state is `contract-locked` with the next work for `FE` only. Fix: `automation/README.md:3` (`planned` → `contract-locked`, contract `5937131`, backend merged), `reply/README.md:3` (add "backend merged `a7aae26`, frontend not built"), PRD rows S3 (`:58`) and S10 (`:65`): `Next` `BE, FE` → `FE`. Other rows with the same pattern stay (they belong to the ARC records job; listed in the PR).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | service (C4) | `apps/api/src/modules/application/ticket/ticket.service.ts` (`solutionOf`), `apps/api/src/test/ticket/work/work.solution.service.test.ts` (new) | `bug-fix`, `backend-testing` | `bun run --cwd apps/api test src/test/ticket/work/work.solution.service.test.ts` fails first: resolve → reopen → request info → close without response gives `solution: null`; resolve and resolve → close still show it; resolve → reopen → resolve shows the new one. `bun run --cwd apps/api typecheck` | – |
| T2 | be | BE | tests and comments (Q4, Q5) | `apps/api/src/test/ticket/clock-default.offset.test.ts` (four route cases, one retention case), `reply/reply.service.ts`, `notification/notification.service.ts`, `notification/jobs/notification-retention.service.ts`, `attachment-cleanup/attachment-cleanup.service.ts` (comments only) | `backend-testing` | `bun run --cwd apps/api test src/test/ticket/clock-default.test.ts` (each new case fails first with `new Date()` in its handler or default; the four failures go in the ledger); `bun run --cwd apps/api typecheck` | T1 |
| T3 | docs | ARC | docs | `docs/architecture/0021-ticket-waiting-automation.md` (Exceptions paragraph), `docs/modules/ticket/work/{README,api,ui}.md` (BR16, A4, AC39, C4 rule), `docs/modules/ticket/automation/README.md`, `docs/modules/ticket/reply/README.md`, `docs/prd/README.md` (rows S3, S10), `docs/prd/frm-it-03-rev01.md` (§3.4 C4 fixed) | `module-documentation` | links resolve; `bun run check:workflow` exit 0; `git diff --check` | T2 |

Gates (not tasks): `backend-security-review` (evidence `docs/reviews/2026-12-17-ticket-solution-clock-exceptions-security.md`, then `bun run check:security`); CODE review loop on the branch by `codex:gpt-6-luna`, effort medium, read-only, cap 5, records `docs/reviews/2026-12-17-ticket-solution-clock-exceptions-code-r<N>.md`; every finding of any severity is fixed unless rejected with evidence. Final `backend-verify` once on the final commit. Then push, draft PR, `gh pr ready`, wait for `ci-ok`. No merge.

## Execution Context

- Plan approved: user, 2026-12-17 (approved in advance: "finish without further user stops")
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: claude:claude-sonnet-5-5 (user, 2026-12-17)
- Code reviewer: codex:gpt-6-luna effort medium, read-only
- Review cap: 5
- Finish: push + draft PR + `gh pr ready` + CI check (`ci-ok`); the orchestrator merges
- Team mode: team (`origin/main`)
- Positions: SA=Mikael; ARC=Mikael; BE=Mikael; FE=n/a; QA=Ragel (outside this session)

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| build | T1 | claude:claude-sonnet-5-5 | f98c8a2 → c08b1fd | `bun run --cwd apps/api test src/test/ticket/work/work.solution.service.test.ts` | 1 → 0 | RED: the chain resolve, reopen, request info, close without response returned the old solution body "Solusi pertama" (3 other cases passed). GREEN after `solutionOf` checks `resolved_at`. Neighbors `src/test/ticket/work`, `ticket.read.service`, `ticket.route`: 448 pass, 0 fail. API typecheck exit 0 |
| build | T2 | claude:claude-sonnet-5-5 | c08b1fd → deb306a | offset suite with `TEST_CLOCK_AT` +400 days, direct run; five production lines mutated (four handlers to `new Date()`, retention default to a business-clock value), then restored with `git checkout --` | 1 → 0 | Mutated run: the five new cases failed (priority-counts, category-counts, workload, first-response, retention survives); two #133 cases failed too. Restored run: 31 pass, 0 fail. Affected suites (`clock-default`, `notification`, `reply`, `attachment-cleanup`, `summary`, `dashboard`): 670 pass, 0 fail. API typecheck exit 0 |
| build | T3 | claude:claude-sonnet-5-5 | deb306a → this commit | `bun run check:workflow`; `git diff --check` | 0 | workflow 0 error. ADR 0021 → Exceptions (six sites and the N6 risk), work BR16/AC39/A4/api/ui, automation and reply status lines, PRD rows S3 and S10, gap C4 |
| review | CODE r1 | codex:gpt-6-luna (medium) | a4a2e48 → d62e875 | whole diff: BLOCKED, zero findings (17 files, about 150 of 613 lines read; not an approval). Split into slices A, B, C | – | A REVISE (F1 medium, F2 and F3 low), B REVISE (F1 low), C APPROVED. F1, F3, B-F1 fixed. A-F2 rejected: `solutionOf` reads no actor. Record `docs/reviews/2026-12-17-ticket-solution-clock-exceptions-code-r1.md`. After the fix: clock-default and solution suites 5 pass; offset suite direct run 31 pass, 0 fail; API typecheck exit 0 |
| review | CODE r2 | codex:gpt-6-luna (medium) | d62e875 | delta since a4a2e48 plus the r1 record | 0 | APPROVED, no finding. Record `docs/reviews/2026-12-17-ticket-solution-clock-exceptions-code-r2.md` |
| merge | – | orchestrator | 2de3823 → 7223509 | PR #140 was `CONFLICTING` (no CI ran). The orchestrator merged `origin/main` 3ff6b46 into the branch; the only conflict was the §3.4 line of `docs/prd/frm-it-03-rev01.md` (C8 fixed on the SSO branch, C4 on this branch). A rebase needed a force-push, which the permission rules deny. Backup of the rebased head: `backup/a3-rebased` | 0 | `apps/` and `packages/` are identical to the rebased head. On the rebased head: `apps/api gate` exit 0, `check-parity --strict` 0 error, API tests 2527 pass, 31 skip, 0 fail. `check:security` on 7223509: `PASS (20 changed files, 1 security scope(s))`, same line as the evidence file |
| env | – | claude:claude-sonnet-5-5 | – | `bun run --cwd apps/api test:setup` refused the track DB (script targets only `ticketing_test`); `env DATABASE_URL=… bunx --cwd apps/api prisma migrate deploy` on the track dev and test DBs; `prisma generate` ran in `test:setup` | 0 | #133 migrations `ticket_attachment_uploader` and `ticket_status_updated_index` applied. `S3_*` missing from the track `.env` files: tests ran with `env S3_*=placeholder` |

## Record

Bug: after resolve, reopen, request info, and close without response, the ticket detail shows the refused solution (`solution` not null).
Root cause: `solutionOf` tests the status only (`ticket.service.ts:93-97`). Reopen clears `resolved_at` (`work.service.ts:406`). A close without response leaves it null (`work.service.ts:266-272`), and the ticket ends `closed`, so the old solution passes the status test. Evidence: RED test output `/tmp/frm-wave1/a3/t1-red.txt` (received body "Solusi pertama").
Fix: `solutionOf` also requires `resolved_at` to be set (`c08b1fd`). Q4 and Q5 add tests and comments only (`deb306a`); docs in `64089fb`.
Test: `work.solution.service.test.ts` "resolve, reopen, request info, close without response: the stale solution is gone" — failed before, passes after. Q4 cases: each failed with its handler on `new Date()`, passes on `businessNow()`.
Verification: affected suites green (448 pass in the work, read, and route suites; 670 pass in the clock, notification, reply, cleanup, summary, and dashboard suites); API typecheck exit 0; `check:workflow` 0 error; `check:security` PASS (17 files). The full gate runs once on the final commit.
Security: one low note F1 (accepted), no high or medium. See `docs/reviews/2026-12-17-ticket-solution-clock-exceptions-security.md`.
Review: `docs/reviews/2026-12-17-ticket-solution-clock-exceptions-code-r1.md` (REVISE, fixed in `d62e875`) and `docs/reviews/2026-12-17-ticket-solution-clock-exceptions-code-r2.md` (APPROVED on `d62e875`).
Related risks: `ticket_replies.created_at`, `ticket_attachments.created_at`, and `notifications.created_at` keep the real clock (ADR 0021 → Exceptions, residual risk). Other ticket rows of the PRD have the same status pattern as S3 and S10 (backend merged, frontend not built) and keep their old text; the ARC records job owns them.

QA report: n/a — no endpoint, screen, or form change; QA is outside this session (holder Ragel). Merge policy: the user decides (POLICY → Manual merge rule).

Lessons: none written — the brief forbids writing `docs/lessons/` on this track. The candidates go in the final report to the orchestrator.
