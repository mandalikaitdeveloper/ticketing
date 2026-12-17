# Plan: frm-rev01-decisions

Date: 2026-12-17 · Branch: `docs/frm-rev01-decisions` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-` (product level: `docs/prd/`), [department](../modules/department/README.md)

## Brief

- Goal: record the user decisions of 2026-12-17 on the nine pending rows of `docs/prd/frm-it-03-rev01.md` → section 2, and list the work they start.
- Expected result: each row of section 2 shows its decision and its source. The department deviation table has the row for FRM line 482 (Q7). Section 5 lists the follow-up branches.
- Non-goals: no code; no ADR (the new ADRs come with their branches); the other ARC records of audit step 3 (P2–P4, P6).

## Design

Decisions (user, 2026-12-17, after sourced research in this session):

| Row | Decision | Follow-up |
|---|---|---|
| 1 | Keep the history rows for `assigned_at`, `started_at`, `closed_at`, `closed_reason`. Write `ticket_changes.created_at` with the business clock, so DB-03, the calendar bars, and PR-10 agree under `TEST_CLOCK_AT`. Amend ADR 0021 decision 4. | `bugfix/` (Standard) |
| 2 | Add `uploader_id` with a backfill. Keep `kind` instead of `mime_type`. Attachments stay on S3 (ADR 0014). | same branch (migration) |
| 3 | Add `(status, updated_at)` only after `EXPLAIN` on the Admin list and the Staff history list shows a need. | same branch (measure) |
| 4 | Keep the role-scoped list endpoints and the action endpoints (Google AIP-136, AIP-216; OWASP API5:2023). | none |
| 5 | Keep the envelope, the same as ERP-FLAMBOYAN. A change (RFC 9457 problem+json or one discriminant key) is a joint proposal with ERP later. | ERP proposal |
| 6 | Move all Ticketing RBAC to per-action permission keys in the ERP manifest, with data-scope keys, and ERP Jabatan presets equal to the FRM §IV matrix. This follows ADR 0007 and 0011 and replaces ADR 0012 decision 6. The categories read follows. | `feature/` (Full), before the FE |
| 7 | No CSRF token: the bearer header, `SameSite=Strict`, the origin guard, PKCE, nonce, and state cover FRM §XV (OWASP CSRF Cheat Sheet; ASVS 5.0 V3.5; RFC 9700 §2.1). Fix the fail-open default: `NODE_ENV` defaults to `development`, which turns off the origin guard and opens CORS (`apps/api/src/config/env.ts:49`, `middleware/origin.ts:7`, `app.ts:58`). Report the same default to ERP (`ERP apps/api/src/config/env.ts:21`). | `bugfix/` + ERP report |
| 8 | Keep the redirect to `/auth/sso-error?reason=provider_error`. Change the label to "ERP tidak dapat dihubungi" (FRM text). LG-07 expects the page, not a 503. | `bugfix/` (FE label) |
| 9 | Record the missing deviation row: FRM line 482 (the IT Admin fills the department) is void by Q7. | this branch |

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | product docs | `docs/prd/frm-it-03-rev01.md` (section 2 Decision column, section 3 LG-07 and KM-06 notes, section 5), `docs/modules/department/README.md` (Deviation table) | `module-documentation` | `grep -c 'PENDING (user)' docs/prd/frm-it-03-rev01.md` prints 0; `bun run check:workflow` exit 0; `git diff --check` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | `self-review ARC` ledger row; push, ready PR, `ci-ok` green; the user merges | T1 |

## Execution Context

- Plan approved: user, 2026-12-17 (Plan stop answer: "Ya, setujui")
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (ARC holder Mikael)
- Code reviewer: none (docs job outside the steering files, flow §2.0)
- Review cap: -
- Finish: push + ready PR + CI check; the user merges
- Team mode: team (`origin/main`)
- Positions: SA=Mikael; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| build | T1 | claude:claude-opus-5-5 | d51a450 → 403c16a | `grep -c 'PENDING (user)' docs/prd/frm-it-03-rev01.md`; `bun run check:workflow`; `git diff --check`; `check:positions` | 0 | 0 PENDING rows; workflow 0 error; positions 0 error |
| self-review ARC | T1 | claude:claude-opus-5-5 | 403c16a → this commit | re-read section 2 Decision column against the plan Design table; FRM section of the Q7 row checked in the FRM text (§XII) | 0 | 9 rows match the user answers; Q7 row cites §XII, not a line number of another text copy |

## Record

QA report: n/a — docs only, product record

Lessons: none
