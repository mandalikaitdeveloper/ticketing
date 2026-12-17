# Plan: SSO callback query in every log line; keep the extension when a file name is cut

Date: 2026-12-17 · Branch: `bugfix/sso-callback-log-redaction` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [auth](../modules/auth/README.md), [ticket/reply](../modules/ticket/reply/README.md)

## Brief

- Goal: close QA findings Q1 (medium), Q3 (low), and Q2 (low) of [the QA report](../qa/2026-12-17-frm-audit-gaps.md) (PR #132, QA Ragel, result FAIL).
- Expected result: no log line at any level holds a `code`, `state`, or `session_state` value (BR10). The key match ignores case. A valid file with a name over 255 characters is stored with the name cut to 255 and the extension kept (BR17).
- Non-goals: `modules/auth/sso/`, `config/env.ts`, `middleware/origin.ts` (A1), ticket clock files (A3), Q4, Q5, Q6 of the report. No contract, schema, or migration change.

## Design

- Q1 symptom: with `LOG_LEVEL` `http` or more verbose, `GET /api/auth/sso/callback?code=…&state=…&session_state=…` appears in clear text in the lines `<-- GET <path>?<query>` and `--> GET <path>?<query> <status> <time>` (QA BB36, WB15: 100 lines). Default `info`: no line (BB35).
- Q1 expected result: BR10 says "never"; source is the QA report and the user's task text.
- Q1 root cause: `apps/api/src/app.ts:74` passes `(str) => logger.http(str)` to Hono's `logger`. Hono builds the path from `url.slice(url.indexOf("/", 8))` (`hono/dist/middleware/logger/index.js`), so the line holds the full query. `SENSITIVE_KEY` in `lib/logger.ts:5` redacts metadata keys, not the message string.
- Q1 fix: export `redactQueryInLine(line)` from `middleware/request.logger.ts`. It rewrites the value of each redacted key in the query of a log line. `app.ts:74` calls it. The key test is one shared helper, so `redactQuery` and the line function use one rule (DRY, no second key list).
- Q3 root cause: `REDACTED_QUERY_KEYS.has(key)` at `request.logger.ts:19` matches the exact lower-case key. Fix: compare `key.toLowerCase()`. The line function also decodes the key (`%63ode` is `code`).
- Q2 symptom: a PDF with a 256-character name `….pdf` gets 422 "bukan PDF, JPG, PNG, atau TXT". Root cause: `baseFileName` cuts to 255 code points (`document-file.ts:62`) before `hasMatchingExtension` reads the extension (`:79`). The cut removes `.pdf`.
- Q2 expected result: BR17 wins (user decision 2026-12-17): shorten the base name, keep the extension, then check the extension. Fix: `baseFileName` cuts the text before the last dot and keeps the extension (the dot plus at most 9 code points). A longer tail is no extension and falls back to a plain cut.
- Q2 docs: `docs/modules/ticket/reply/data.md:123` says "cuts the result to 255 characters". It must say the extension stays. SA text, holder Mikael.
- Files outside the plan stay as they are. `app.ts` changes the import line and line 74 only, so the merge with track A1 stays clean.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | middleware, app wiring (Q1, Q3) | `apps/api/src/middleware/request.logger.ts`, `apps/api/src/app.ts`, `apps/api/src/test/app/log-redaction.test.ts` (new), `apps/api/src/test/middleware/request.logger.test.ts` | `backend-testing` | `bun run --cwd apps/api test src/test/app/log-redaction.test.ts src/test/middleware/request.logger.test.ts` (fails first: 6 fail) | – |
| T2 | be | BE | lib (Q2) | `apps/api/src/lib/document-file.ts`, `apps/api/src/test/lib/document-file.test.ts`, `apps/api/src/test/ticket/reply/reply.post.service.test.ts` | `backend-testing` | `bun run --cwd apps/api test src/test/lib/document-file.test.ts src/test/ticket/reply/reply.post.service.test.ts` (fails first: 7 fail) | – |
| T3 | docs | SA | module doc (Q2) | `docs/modules/ticket/reply/data.md` | `module-documentation` | The text names the cut and the kept extension; no build or test (docs only) | T2 |
| T4 | be | BE | gates | `docs/reviews/2026-12-17-sso-callback-log-redaction-security.md`, `docs/reviews/2026-12-17-sso-callback-log-redaction-code-branch-r<N>.md` | `backend-security-review`, `backend-code-review` | `bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` PASS; CODE review APPROVED | T1, T2, T3 |
| T5 | be | BE | finish | – | `backend-verify`, `branch-finish` | `backend-verify` on the final commit; push; draft PR; `ci-ok` green | T4 |

Test cases of T1: the whole app (`app.request` on the callback, spies on every logger level) shows no marker for lower-case keys, upper-case keys, percent-encoded keys, repeated keys, and a 3,000-character `code`. Other query values stay readable in the line. T2: boundary 255, 256, 300, 5000 characters ending `.pdf` with PDF bytes gives `ok`, name length 255, ends `.pdf`; `.PDF` and `.jpeg` keep their case; an emoji at the cut is not split; a wrong or missing extension is still refused; the service stores `original_name` of at most 255 characters.

The RED run exists: 13 tests fail on `5798b1f`-based code (`/tmp/frm-wave1/log/red.txt`). The test files wait in `/tmp/frm-wave1/log/` until the Plan stop (flow §5), then move into T1 and T2.

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop, flow §5; in this tab). Also approved by the user 2026-12-17 (blanket instruction via the orchestrator): finish without further user stops, mode 1; ask only for a product decision or a flow §5 blocker; fix every review finding of any severity unless rejected with evidence
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-sonnet-5-5 (this session)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage CODE
- Review cap: 5 (bugfix)
- Finish: push + draft PR, `gh pr ready`, CI check until `ci-ok` is green; the orchestrator merges
- Team mode: team (`origin/main`)
- Positions: SA=Mikael; ARC=Mikael; BE=Mikael; FE=Mikael; QA=Ragel (out of scope; "QA re-test: Ragel (BB30, BB36, BB37, WB13, WB15)" goes into the PR body)

## Ledger

Format: `docs/ai-development-flow.md` §7.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| RED | T1, T2 | claude:claude-sonnet-5-5 | a781edf | `bun run --cwd apps/api test` on the four test files | 1 | 13 fail, 100 pass; the Q1, Q3, Q2 cases fail for the cause above |
| T1 | T1 | claude:claude-sonnet-5-5 | e97d7c2 → 65470c4 | the four test files | 0 | 113 pass, 0 fail |
| T2 | T2 | claude:claude-sonnet-5-5 | 65470c4 → ed2b961 | the four test files | 0 | 113 pass, 0 fail |
| T3 | T3 | claude:claude-sonnet-5-5 | ed2b961 → bb5784e | docs only, no run | – | `data.md` line 123 |
| security | T1–T3 | claude:claude-sonnet-5-5 | bb5784e | `bun run check:security -- --base a781edf --head HEAD` | 0 | PASS (10 changed files, 1 security scope); `docs/reviews/2026-12-17-sso-callback-log-redaction-security.md` |
| review-CODE r1 | T1–T3 | codex:gpt-6-luna medium | f19bfd4 | `codex exec -s read-only` | 0 | BLOCKED (unread) |
| review-CODE r2 | T1–T3 | codex:gpt-6-luna medium | f19bfd4 | `codex exec -s read-only` | 0 | APPROVED, 0 findings |
| RED (self-check F1) | T1 | claude:claude-sonnet-5-5 | f4b267f | `bun run --cwd apps/api test src/test/app/log-redaction.test.ts` | 1 | 6 fail, 6 pass (`;` pairs, bracket keys) |
| fix (self-check F1) | T1 | claude:claude-sonnet-5-5 | f4b267f → 7ffa002 | same file plus `request.logger.test.ts` | 0 | 22 pass, 0 fail |
| verify (delta) | T1 | claude:claude-sonnet-5-5 | 7ffa002 | `bun run --cwd apps/api gate`; affected tests (`src/test/app`, `middleware`, `lib/document-file`, `ticket/reply`) | 0; 0 | conventions, arch, `tsc` clean; 369 pass, 0 fail |
| review-CODE r3 (delta) | T1 | codex:gpt-6-luna medium | 7ffa002 | `codex exec -s read-only` | 0 | APPROVED, 0 findings; self-check F1 accepted and fixed, F2 rejected with evidence (`…-code-branch-r3.md`) |

## Record

Bug: QA Q1 (medium), Q3 (low), Q2 (low) of `docs/qa/2026-12-17-frm-audit-gaps.md`. Q1: at `LOG_LEVEL` `http` the lines `<-- GET /api/auth/sso/callback?code=…` and `--> …` hold `code`, `state`, `session_state` in clear text (BB36, WB15). Q3: `CODE`, `State`, `SESSION_STATE` are not redacted (BB37). Q2: a valid PDF with a 256-character name gets 422 (BB30, WB13).
Root cause: Q1 `apps/api/src/app.ts:74` passes the raw Hono logger line (path plus query) to `logger.http`; `lib/logger.ts` `SENSITIVE_KEY` redacts metadata keys only. Q3 `request.logger.ts` matched the exact lower-case key. Q2 `document-file.ts` `baseFileName` cut to 255 code points before `hasMatchingExtension` read the extension.
Fix: `redactQueryInLine` and a case-insensitive `isRedactedQueryKey` in `middleware/request.logger.ts`; `app.ts:74` wraps the Hono line (65470c4). `cutKeepingExtension` in `lib/document-file.ts` (ed2b961). `data.md` text (bb5784e).
Test: `test/app/log-redaction.test.ts` (new, whole app, spies on every logger level), `test/middleware/request.logger.test.ts`, `test/lib/document-file.test.ts`, `test/ticket/reply/reply.post.service.test.ts` — 13 failed before (`/tmp/frm-wave1/log/red.txt`), 113 pass after (`/tmp/frm-wave1/log/green.txt`).
Verification: the four files above, exit 0; `bun run check:security` PASS (10 changed files, 1 security scope). The full gate follows in `branch-finish` §2.
Security: none of high or medium; low F1 accepted (other query values stay readable by design) — `docs/reviews/2026-12-17-sso-callback-log-redaction-security.md`.
Review: codex:gpt-6-luna medium, APPROVED, 0 findings (`docs/reviews/2026-12-17-sso-callback-log-redaction-code-branch-r2.md`). Round 1 returned BLOCKED (unread; the reviewer ran `pwd` only; `…-r1.md`); the user chose a rerun with a fixed spec. Round 3 (delta `7ffa002`, after the orchestrator's self-check F1 fix): APPROVED, 0 findings (`…-code-branch-r3.md`); F2 of the self-check rejected with evidence there.
Related risks: Q4, Q5, Q6 of the QA report stay open (other tracks). A query value under a key other than the three SSO keys stays readable in the log by design (BR10).

QA report: n/a — the QA holder (Ragel) re-tests BB30, BB36, BB37, WB13, WB15 after the merge; QA is out of scope of this track.

Lessons: none yet. Candidate: a check of the "whole app" log (not one middleware) for each BR that says "never" in a log.
