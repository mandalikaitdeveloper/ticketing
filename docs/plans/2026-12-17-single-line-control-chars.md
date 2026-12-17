# Plan: single-line-control-chars

Date: 2026-12-17 · Branch: `bugfix/single-line-control-chars` (flow §2.0) · Tier: Bug, escalated to Standard by the shared contract change (flow §2.1) · Job: bugfix
Modules: [ticket](../modules/ticket/README.md), [department](../modules/department/README.md), [category](../modules/category/README.md), [holiday](../modules/holiday/README.md), [auth](../modules/auth/README.md)

## Brief

- Goal: after L201 (`noNul`), a one-line field still accepts newline, BEL, ESC, C1, and bidi controls.
- Expected result: a one-line field refuses the whole set with 422 and an Indonesian message. A multi-line field refuses the set except tab, LF, and CR. BR13 claim cleaning removes the same set.
- Non-goals: query params, the FE (forms use the shared schemas), a new permission, a migration.

## Design

- Symptom: browser QA r2 (`/tmp/qa-e2e/progress.md`, "R2 F2" and "R2 item3").
- Rule source: the orchestrator decision of 2026-12-17 (pre-release autonomy, security hardening). No new product rule.
- Forbidden set (one definition, `packages/shared/src/lib/text.ts`): C0 U+0000 to U+001F, DEL, C1 U+0080 to U+009F, bidi U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069.
- Root cause: `noNul` refused NUL only on ticket title, department `display_name`, and others. `stripControlCharacters` removed C0 and DEL only.
- U+0085 finding: no server code strips it. `String.prototype.trim()` keeps U+0085 and a probe (`"a\u0085".trim().length` is 2) shows it. U+0085 draws nothing, so QA saw it vanish. The route test now refuses it. [Likely] a browser input shows nothing for it too.
- Field map (from the UI docs; an `<input>` is one line, a `<textarea>` is multi-line):
  - one line, `noControlCharacters`: ticket `title`; department `display_name` and `slug`; category and holiday `name` (already); integration client `name` and `domain`; key `label`.
  - multi-line, `noControlCharactersMultiline`: ticket `description`; reply `body` (reply, request-info, resolve, reopen); reject and close `reason`; integration client `description` (no FE screen yet, so a description is treated as free text).
- `noNul` is removed. Both new checks cover NUL. The check runs after `.trim()`, so an edge newline or tab of a one-line value is trimmed, not refused.
- Docs: CONVENTIONS section "Typed text and control characters", ticket `api.md`, department, category, and holiday `api.md` 422 rows, auth BR13, L201 rule text, new L202.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | shared | ARC | contract | `packages/shared/src/lib/text.ts`, `text.test.ts`, the request schemas | `backend-endpoint` | `bun test packages/shared/src/lib/text.test.ts` (fails first) | – |
| T2 | be | BE | route test | `apps/api/src/test/ticket/ticket.text-control.route.test.ts`, `ticket.text-nul.route.test.ts` | `bug-fix`, `backend-testing` | `bun run --cwd apps/api test src/test/ticket` (fails first) | T1 |
| T3 | be | BE | schema + test | `sso.schema.ts` (no change: it calls `stripControlCharacters`), `sso.callback.test.ts` | `backend-auth`, `backend-testing` | `bun run --cwd apps/api test src/test/auth` (fails first) | T1 |
| T4 | docs | BE | docs | CONVENTIONS, module `api.md` rows, auth BR13, L201, L202 | `module-documentation`, `lessons-learned` | read-only check | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 (orchestrator session, pre-release autonomy; Plan stop and start bundle)
- Execution mode: 1 (Full execution)
- Transport: inline
- Main executor: agent:claude-sonnet-5-5
- Code reviewer: codex gpt-6-luna effort medium
- Review cap: 5
- Finish: push + PR + CI check
- Team mode: team
- Positions: SA=Mikael; ARC=Mikael; BE=Mikael; FE=n/a (no FE change); QA=Mikael

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 RED | T1 | claude:sonnet-5-5 | b4140f0 → b4140f0 | `bun test packages/shared/src/lib/text.test.ts` (stub of the multi-line check) | 1 | assertion failures on C1 and bidi (`/tmp/ctrl-fix/red-shared.txt`) |
| T2 RED | T2 | claude:sonnet-5-5 | b4140f0 → b4140f0 | `bun run --cwd apps/api test src/test/ticket/ticket.text-control.route.test.ts` | 1 | 55 fail: 201 instead of 422 (`/tmp/ctrl-fix/red-route.txt`) |
| GREEN | T1–T3 | claude:sonnet-5-5 | b4140f0 → next commit | shared text test; API route and SSO tests | 0 | 141 API tests pass (`/tmp/ctrl-fix/green-api2.txt`) |

## Record

Bug: a ticket title and a department `display_name` accept newline, BEL, ESC, and C1; bidi controls are stored; BR13 keeps C1 and bidi controls.
Root cause: `noNul` refused only NUL, and `stripControlCharacters` removed only C0 and DEL — evidence: `packages/shared/src/lib/text.ts` (before), `ticket.text-control.route.test.ts` RED (201 instead of 422). U+0085 is not stripped by code; it draws nothing.
Fix: one forbidden set and two checks in `text.ts`; schemas by line mode; `stripControlCharacters` removes the whole set.
Test: `text.test.ts`, `ticket.text-control.route.test.ts`, `sso.callback.test.ts` — failed before, pass after.
Lessons: L202
