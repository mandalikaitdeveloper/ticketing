# Plan: frm-audit-gaps

Date: 2026-12-17 · Branch: `bugfix/frm-audit-gaps` (flow §2.0) · Tier: Standard (escalated from Bug: C1 crosses the modules `ticket` and `it-calendar`, C3 changes the logging of the SSO callback)
Modules: [ticket/automation](../modules/ticket/automation/README.md), [ticket/reply](../modules/ticket/reply/README.md), [auth](../modules/auth/README.md), [it-calendar](../modules/it-calendar/README.md)

## Change brief

The BE audit of 2026-12-17 (`docs/prd/frm-it-03-rev01.md` → section 3, gaps C1–C3) found three medium code gaps. This branch fixes them. C4–C10 (low) are non-goals; each stays in the Rev.01 record.

| Gap | Symptom | Root cause (evidence) | Expected result (source) |
|---|---|---|---|
| C1 | With `TEST_CLOCK_AT` set, the menu counters, the summary cards, the dashboard cards, and the IT calendar compare targets with the real time. The list and the detail use the test time. Both disagree on one screen set (DB-02, DB-03, KL). | The controllers pass `new Date()`: `summary.controller.ts:12-20`, `dashboard.controller.ts:15-19`. The service defaults are `new Date()`: `summary.service.ts:34,76,133,145,158`, `dashboard.service.ts:42,69,97`, `it-calendar.service.ts:154`. S7, S11, and S12 came after ADR 0021 decision 4 and did not take `businessNow()`. | automation BR22 ("moves every now that a ticket service compares"), new AC36; ADR 0021 decision 4 |
| C2 | `laporan.html` is stored as TXT. A PNG named `foto.pdf` is stored as PNG. TK-05 wants both refused. | `lib/document-file.ts:33-37` reads only the bytes. reply BR13 said "never from the extension". | User decision 2026-12-17: the extension must be in the allowlist and must match the content. reply BR13 (changed), new AC67; FRM §XV, TK-05; work AB16 |
| C3 | The request log line of `GET /api/auth/sso/callback` holds `code`, `state`, and `session_state` in clear text. | `request.logger.ts:23,42` logs the raw query; `logger.ts:5` `SENSITIVE_KEY` has no such key. A validator on the route would not help: the valid query still holds them. | auth BR10 (new), AC6; FRM §XV "Log tidak memuat ... data SSO" |

Module docs delta (SA, this branch, before the plan): reply BR13 and AC67, automation AC36, auth BR10 and AC6. No ADR change: ADR 0021 already names "every ticket service". Database `created_at` defaults keep the real clock (ADR 0021 decision 4); that stays.

Codebase findings:
- `apps/api/src/lib/clock.ts` exports `businessNow()`. The pattern for a default-clock test is `apps/api/src/test/ticket/clock-default.test.ts`, which runs `clock-default.offset.test.ts` in a child process with `TEST_CLOCK_AT` 400 days ahead. C1 tests extend that file; no case mocks the clock (the rule of that file).
- `apps/api/src/modules/application/ticket/internal/attachment.shared.ts:43` is the only caller of `checkDocumentFile`, for ticket create, reply, and work posts. The reason `kind` already maps to 422 with the file index. C2 needs no new error code and no contract change.
- `TICKET_ATTACHMENT_KIND_MAP` (`@ticketing/shared`) holds one extension per kind (`jpg`). The allowlist of `.jpeg` stays local in `lib/document-file.ts`; the contract does not change.
- `requestLogger` builds `query` from `c.req.valid('query')` or `c.req.query()`. The redaction applies to the `query` object only, so the `code` field of an error log or of an integration client body stays visible.
- Existing tests that change with C2: `src/test/lib/document-file.test.ts:53` (PNG named `report.pdf` is now refused), and any test that posts bytes under a name of another kind. T7 adjusts them to the new rule; it never weakens a case.

Non-goals: C4–C10; the FE; the ARC records of audit step 3; `TICKET_ATTACHMENT_KIND_MAP`; ADR edits.

## Per position

Hand-off order: SA → ARC → BE → ARC (records) → QA (`docs/team.md` → Hand-offs).

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Mikael | T1–T3 | Docs delta committed; SA note with the self-review | ARC (Mikael) |
| ARC | Mikael | T4–T5, T11–T12 | Start bundle approved, `self-review ARC` row; records: status lines of the touched rules; draft PR | BE (Mikael); after T12: QA (Ragel Listiyono) |
| BE | Mikael | T6–T10 | `be` tasks in the ledger, affected tests and API type check green, security evidence, CODE review `APPROVED` | ARC (Mikael) |
| QA | Ragel Listiyono (user, 2026-12-17) | T13 | QA report `docs/qa/2026-12-17-frm-audit-gaps.md` PASS, written in Ragel's session. Mikael built the BE track, so Mikael does not run it (`docs/team.md` → Review rules item 4) | User (end stop) |

The full gate (`backend-verify`) runs once on the final commit in `branch-finish` §2.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | `docs/modules/ticket/reply/README.md` (BR13, AC67), `docs/modules/ticket/automation/README.md` (AC36), `docs/modules/auth/README.md` (BR10, AC6) | `module-documentation` | – | Each new AC names its BR; user decision for C2 recorded in BR13 | – |
| T2 | docs | SA | self-review | – | `feature-discovery` | – | Ledger row `self-review SA`: every changed BR has an AC with a negative case | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Note in the ledger: docs commit, next ARC (Mikael) | T2 |
| T4 | docs | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC`; combined DESIGN+PLAN review by codex (flow §7) `APPROVED` before the start bundle | T3 |
| T5 | docs | ARC | hand-off | – | none (hand-off) | – | Start bundle approved; plan commit SHA; next BE (Mikael). No contract lock (no schema or contract change) | T4 |
| T6 | be | BE | service + controller | `apps/api/src/modules/application/ticket/summary/summary.{controller,service}.ts`, `.../ticket/dashboard/dashboard.{controller,service}.ts`, `.../it-calendar/it-calendar.service.ts` (and its controller when it passes a time), `apps/api/src/test/ticket/clock-default.offset.test.ts` | `bug-fix`, `backend-testing` | A04 | `bun run --cwd apps/api test src/test/ticket/clock-default.test.ts` fails first (AC36), then passes. The new cases run inside the `TEST_CLOCK_AT` child process and go through the routes (`app.request` with an access token): the counters, one summary card, one dashboard card, and the calendar entries each show a ticket as late against the test time. A service-only case does not count, because the controllers pass `new Date()` today; `bun run --cwd apps/api test src/test/ticket/summary src/test/ticket/dashboard src/test/it-calendar` green | T5 |
| T7 | be | BE | lib | `apps/api/src/lib/document-file.ts`, `apps/api/src/test/lib/document-file.test.ts`, the reply or create service test that holds AC67, any test that posts bytes under the name of another kind | `bug-fix`, `file-upload`, `backend-testing` | S19 | `bun run --cwd apps/api test src/test/lib/document-file.test.ts` fails first (AC67), then passes; `bun run --cwd apps/api test src/test/ticket` green | T5 |
| T8 | be | BE | middleware | `apps/api/src/middleware/request.logger.ts`, `apps/api/src/test/middleware/request.logger.test.ts` | `bug-fix`, `backend-security-review`, `backend-testing` | S03 | `bun run --cwd apps/api test src/test/middleware/request.logger.test.ts` fails first (AC6), then passes; `bun run --cwd apps/api test src/test/auth` green | T5 |
| T9 | be | BE | self-review | – | `backend-security-review` | – | `bun run --cwd apps/api typecheck`; affected tests green; security evidence file and `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` PASS; ledger row `self-review BE` | T6, T7, T8 |
| T10 | be | BE | hand-off | – | none (hand-off) | – | CODE branch review by codex (`.agents/prompt-review.md`, stage CODE, cap 5) `APPROVED`, records in `docs/reviews/2026-12-17-frm-audit-gaps-code-branch-r<n>.md`; next ARC (Mikael) | T9 |
| T11 | docs | ARC | records | `docs/modules/ticket/reply/README.md`, `docs/modules/ticket/automation/README.md`, `docs/modules/auth/README.md` (status of the touched rows), `docs/prd/frm-it-03-rev01.md` (C1–C3 marked fixed; TK-05 note) | `module-documentation` | – | Links resolve; `bun run check:workflow` exit 0 | T10 |
| T12 | docs | ARC | hand-off | – | `branch-finish` | – | Full gate (`backend-verify`) on the final commit, push, draft PR, CI check; hand-off to QA (Ragel Listiyono). ARC stops | T11 |
| T13 | qa | QA | final review | `docs/qa/2026-12-17-frm-audit-gaps.md` | none (QA checklist: docs/qa/README.md) | – | QA report PASS, no open high or medium finding, sign-off; then the end stop to the user | T12 |

Notes:
- N1: C1 changes the default `now` and the controller argument only. No query, no rule of "late" (C10) changes.
- N2: C2 compares the lower-case extension after the last dot of `baseFileName(name)` with the kind: `pdf`→pdf, `jpg`/`jpeg`→jpg, `png`→png, `txt`→txt. It reads the base name before the `lampiran.<ext>` fallback of `cleanFileName`, so an empty, `.`, `..`, or path-only name has no extension and is refused. Only the last extension counts: `a.pdf.txt` with text content is accepted as TXT, the same rule as the content check. The check runs after the content check, so the reason stays `kind`.
- N3: C3 shows `code`, `state`, and `session_state` as `[REDACTED]` in the `query` of a log line, on every path. It does not add them to `SENSITIVE_KEY` (rule S03 covers body fields), because a prefix match on `code` would hide the `code` of error logs.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| be | claude:sonnet (BE holder Mikael) | `bugfix/frm-audit-gaps` (this worktree) | the files of T6–T8, `docs/reviews/*-security.md` | `packages/`, `apps/web/`, `apps/api/prisma/` |
| docs | this session (ARC/SA holder Mikael) | `bugfix/frm-audit-gaps` | `docs/modules/` rows above, `docs/prd/frm-it-03-rev01.md`, this plan | `apps/`, `packages/` |

## Execution Context

- Plan approved: user, 2026-12-17 (start bundle: "Setuju, 1 = Full execution")
- Execution mode: 1
- Transport: inline
- Orchestrator: none
- Doc author: claude:claude-opus-5-5
- Doc reviewer: codex:gpt-6-luna, effort medium (read-only), stage DESIGN+PLAN. The user chose medium on 2026-12-17; `.agents/prompt-review.md` proposes high for this stage
- Main executor (contract): n/a (no contract lock)
- Parallel executors: `be = claude:sonnet` (user, start-feature step 4, 2026-12-17); `fe = none`
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage CODE
- Review cap: 5
- Finish: push + draft PR + CI check
- GitHub tracking: no
- Team mode: team (`origin/main`)
- Positions: `SA=Mikael; ARC=Mikael; BE=Mikael; FE=n/a; QA=Ragel Listiyono`
- QA report: `docs/qa/2026-12-17-frm-audit-gaps.md`, by Ragel Listiyono (user, 2026-12-17: team + Standard needs a report, `docs/qa/README.md`). Review findings are fixed on this branch as they come
- Contract SHA: n/a
- Fork SHA: n/a (one worktree)
- Base commit: 9f30dd0
- Environment per track: be = dev DB `ticketing_frm_gaps`, test DB `ticketing_frm_gaps_test`, `REDIS_DB` 6 (dev) and 7 (test), API port 4000

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | T2 | claude:claude-opus-5-5 | 55c2df6 → 9bb062b | re-read the delta rows | 0 | BR13 has AC67 (5 refused names, 2 accepted); BR22 has AC36; BR10 has AC6 with the redacted values |
| hand-off SA | T3 | claude:claude-opus-5-5 | 9bb062b | – | – | Docs delta 9bb062b; next ARC (Mikael, same session) |
| self-review ARC | T4 | claude:claude-opus-5-5 | 9bb062b → 24d477e | plan checklist; rule IDs checked in `backend-dev-flow/references/rules.md` | 0 | S14 and N6 replaced by S03 and the file rule; QA=n/a recorded |
| review-DESIGN+PLAN r1 | T4 | codex:gpt-6-luna medium | 24d477e | `codex exec -s read-only` | 0 | CHANGES REQUESTED, 3 findings (2 medium, 1 low), all fixed in 402bf4a; `docs/reviews/2026-12-17-frm-audit-gaps-design-r1.md` |
| review-DESIGN+PLAN r2 | T4 | codex:gpt-6-luna medium | 402bf4a | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-frm-audit-gaps-design-r2.md` |
| baseline | – | claude:claude-opus-5-5 | ec2922a | `bun run --cwd apps/api typecheck`; `bun run --cwd apps/api test` on the affected folders | 0; 0 | 509 pass, 0 fail. `.env.test` got the CI S3 dummy values (sop-gate.yml) first: the copied file had no S3 keys |
| build | T6 | claude:sonnet | 51b8d81 → d26dd0d | `bun run --cwd apps/api test src/test/ticket/clock-default.test.ts` (RED: 4 route cases fail); then `src/test/ticket/summary src/test/ticket/dashboard src/test/it-calendar` | 0 | 4 route cases (counters, status-counts, dashboard late, calendar is_overdue) pass; 319 pass. Root cause: S7, S11, S12 passed `new Date()` after ADR 0021 |
| build | T7 | claude:sonnet | d26dd0d → ba89650 | `bun run --cwd apps/api test src/test/lib/document-file.test.ts src/test/ticket/reply/reply.post.service.test.ts` (RED: 10 fail); then `src/test/ticket` | 0 | 88 pass; 1507 pass. AB3 create case renamed to `foto.png` (PNG bytes) |
| build | T8 | claude:sonnet | ba89650 → 142a97e | `bun run --cwd apps/api test src/test/middleware/request.logger.test.ts` (RED: 3 fail); then `src/test/auth` | 0 | 8 pass; 165 pass |
| security | T9 | claude:sonnet | 142a97e → ebf09b6 | `backend-security-review`; `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` | 0 | `docs/reviews/2026-12-17-frm-audit-gaps-be-security.md`; PASS (19 changed files, 1 security scope); 1 low note accepted |
| self-review BE | T9 | claude:sonnet | ebf09b6 | `bun run --cwd apps/api typecheck` | 0 | Security checklist in the evidence file; no lesson (one-step slips only) |
| review-CODE r1 | T10 | codex:gpt-6-luna medium | aedb1ec | `codex exec -s read-only` | 0 | CHANGES REQUESTED, 1 medium (summary test proved no window); `docs/reviews/2026-12-17-frm-audit-gaps-code-branch-r1.md` |
| fix r1 | T6 | claude:sonnet | aedb1ec → c4bbb28 | `bun run --cwd apps/api test src/test/ticket/clock-default.test.ts` (RED: 21 pass, 1 fail with `new Date()` in `resolutionTimeHandler`); then `src/test/ticket/summary`; `bun run --cwd apps/api typecheck` | 0 | resolution-time route case passes; 116 pass; typecheck exit 0 |
| review-CODE r2 | T10 | codex:gpt-6-luna medium | b62e53b | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-frm-audit-gaps-code-branch-r2.md` |
| hand-off BE | T10 | claude:claude-opus-5-5 | c4bbb28 | – | – | BE track done; next ARC (Mikael, same session) |
| records | T11 | claude:claude-opus-5-5 | b62e53b → bd8f2f2 | `bun run check:workflow` | 0 | reply BR13 and auth BR10 `implemented`; Rev.01 record: C1–C3 fixed, C1 history times stay real (ADR 0021) |
| verify | T12 | claude:claude-opus-5-5 | e944ce1 (main merged) | `bun run check:bun`; `bun run --cwd apps/api gate`; `bun run --cwd apps/api test`; `bun scripts/check-parity.ts --strict`; `bun run check:security -- --base <merge-base> --head HEAD`; `check:positions`; `check-commit-msg` | 0 (all) | 2511 pass, 0 fail (2533 tests, 147 files); parity 0 error; security PASS (22 files, 1 scope); no migration or contract change, so no `test:migration` or shared gate. `lessons check` warns L172 missing from the index (also on main) |
