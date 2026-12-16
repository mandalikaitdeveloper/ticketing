# Plan: ticket attachment name test flake

Date: 2026-12-17 · Branch: `bugfix/ticket-attachment-name-test-flake` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [ticket](../modules/ticket/README.md)

## Brief

- Goal: a test fails about 1 run in 16 although the code is right.
- Expected result: the "original name is not stored" assertion never fails because of a random key.
- Non-goals: product code, other tests that already use a name that cannot occur in a key.

## Design

- Symptom: `ticket.create.files.service.test.ts:211` fails with `Expected to not contain: "a.png"`. The received row holds `ticket-attachments/a3444fe5-…-258a.png`.
- Trigger: the object key is `ticket-attachments/<uuid>.png` (`apps/api/src/lib/document-file.ts:80`). A UUID that ends in `a` makes the key contain `a.png`. Chance: 1 in 16.
- Expected result: the test must prove that the original file name is not stored. Source: the test title and N9 of the S3 plan. The dispatch of the orchestrator confirms it.
- Root cause: the test uses the name `a.png`. A hex UUID can produce this text. The code is right.
- Fix (test only): the upload uses the name `foto-asli-rahasia.png`. The letters `o`, `s`, `l`, `i`, `r`, `h` and `-asli` cannot form this text in a hex UUID plus `.png`. The regression guard fixes `crypto.randomUUID` to a UUID that ends in `a`.
- Sweep: every `not.toContain` and `not.toMatch` under `apps/api/src/test/ticket` and `src/test/lib` was read. Other names (`balasan.png`, `foto.png`, `rahasia…`, `RAHASIA`) hold a non-hex letter. Only line 211 is affected.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | test | `apps/api/src/test/ticket/ticket.create.files.service.test.ts` | `backend-testing` | `bun run --cwd apps/api test src/test/ticket/ticket.create.files.service.test.ts` (fails first with a fixed UUID) | – |

## Execution Context

- Plan approved: orchestrator dispatch (ARC), 2026-12-17
- Execution mode: 1
- Transport: inline
- Main executor: agent:claude-sonnet-5-5 (BE owner of S3)
- Code reviewer: codex:gpt-6-luna medium
- Review cap: 5
- Finish: push + PR (not draft), no merge
- Team mode: team
- Positions: SA=n/a; ARC=orchestrator; BE=this session; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| RED | T1 | claude:claude-sonnet-5-5 | origin/main → – | `bun run --cwd apps/api test src/test/ticket/ticket.create.files.service.test.ts` (UUID fixed, name `a.png`) | 1 | 1 fail: `Expected to not contain: "a.png"` on key `…258a.png` |
| GREEN | T1 | claude:claude-sonnet-5-5 | – → f816517 | same command (name `foto-asli-rahasia.png`) | 0 | 26 pass, 0 fail |
| verify | T1 | claude:claude-sonnet-5-5 | f816517 | `bun run --cwd apps/api typecheck:heap`; `bun run --cwd apps/api check:conventions` | 0 | tsc no output; 0 error, 0 warn |
| review-CODE r1 | T1 | codex:gpt-6-luna medium | f816517 | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-ticket-attachment-name-test-flake-code-branch-r1.md` |

## Record

Bug: `ticket.create.files.service.test.ts` "a failing delete after a failed insert…" failed about 1 run in 16 with `Expected to not contain: "a.png"`.
Root cause: the test file name `a.png` can occur in the key `ticket-attachments/<uuid>.png` when the UUID ends in `a` — evidence: `apps/api/src/lib/document-file.ts:80`; the RED run with a fixed UUID `…258a` fails every time.
Fix: the test fixes `crypto.randomUUID` (restored in `finally`) and uploads `foto-asli-rahasia.png`; it asserts that the name and `rahasia` are not in the rows (f816517). No product code.
Test: the same test — failed before (deterministic with the fixed UUID), passes after.
Verification: the test file 26 pass; `typecheck:heap` and `check:conventions` exit 0. The full gate runs in the final verify of the orchestrator; the change is test-only.
Security: none — checked: test-only diff, no source under `apps/api/src/`, no secret, no dependency.
Review: `docs/reviews/2026-12-17-ticket-attachment-name-test-flake-code-branch-r1.md`, APPROVED, 0 findings.
Related risks: none found. Every other negative assertion under `src/test/ticket` and `src/test/lib` uses a text with a non-hex letter; the reviewer found no other case.

QA report: n/a — test-only change

Lessons: none — one-test slip; the candidate rule (a negative text assertion must use a value that cannot occur in a random hex key) is in the report.
