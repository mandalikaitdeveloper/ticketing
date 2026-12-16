# Review: ticket-dashboard — DESIGN r1

Reviewed commit: `2959cae` · Reviewer: AGY CLI 1.5.32, model `gemini-4-neon-medium`, `agy --mode plan --sandbox --add-dir /tmp/ticket-dashboard` (no-shell rule, L068, L070)
Author: Claude Code (`claude-opus-5-5`), inline, positions SA and ARC (Mikael) · Prompt: `/tmp/ticket-dashboard/review/design-r1.agy.spec.txt`

Reviewer change: the roster named Codex `gpt-6-luna`, effort `medium`. The first run of round 1 (`/tmp/ticket-dashboard/review/design-r1.codex.spec.txt`) ended with "You've hit your usage limit ... try again at Jan 7th, 2027" and gave no verdict. It does not count as a round. The user chose AGY `gemini-4-neon-medium` for the DESIGN and PLAN reviews of S7 (2026-12-16, AskUserQuestion). The family is Google, not Anthropic (`.agents/prompt-review.md` rule 0).

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: The S7 design is well aligned with FRM-IT-03, S6, S12, and the backend/frontend rules, and all arithmetic examples in AC1–AC32 check out. One medium inconsistency in `ui.md` omits `is_system` from the counter-load permission and IT Admin definition, which contradicts AC8, the permission matrix, and `api.md`. Four low findings cover the waiting-period SQL boundary, a broken Markdown table, a stale S6 lock note, and a duration-format edge case.

Findings:
- id: F1
  severity: medium
  rule: FS01
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-dashboard/docs/modules/ticket/summary/ui.md:61
  evidence: The `Counter load` row sets `Permission` to `any role key`, and line 30 defines `"IT Admin key and role IT Admin"` (used in line 64 for `"Penugasan Tiket"`) without mentioning `is_system`. This contradicts `ui.md:40`, `ui.md:108-113` (Permission matrix), `README.md:180` (AC8), and `api.md:16`, where an `is_system` account without a role key loads `/counters` and sees the `"Penugasan Tiket"` counter. If FE gates the counter query on raw role keys per line 61, `is_system` accounts will never fetch counters.
  fix: Change `ui.md:61` permission to `any role key or is_system` (every viewer who sees at least one of the three entries), and add the `is_system` sentence to `ui.md:30` (as in S5 `ui.md:49`).
- id: F2
  severity: low
  rule: -
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-dashboard/docs/modules/ticket/summary/flow.md:63
  evidence: Lines 63 and 96 filter waiting history rows as `"before resolved_at"` (strict `<`), and line 96 describes `LEAD(...) OVER (PARTITION BY ticket_number ORDER BY version)` without stating that only `type = 'info_requested'` rows followed by `next_type = 'answered'` are summed (with 0 when a ticket has no waits). If `answered.created_at` equals `resolved_at` in a fast test, strict `<` drops the `answered` row and leaves the wait unpaired.
  fix: Specify `created_at <= resolved_at` (or all `info_requested`/`answered` rows of the ticket, since a `resolved`/`closed` ticket has none after `resolved_at`), and explicitly state summing `info_requested` → `answered` pairs with a `0` default when none exist.
- id: F3
  severity: low
  rule: module-documentation
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-dashboard/docs/modules/ticket/summary/README.md:332
  evidence: A blank line between row 6 (line 331) and row 7 (line 333) breaks the `Delta to module-level docs` Markdown table so rows 7–10 render outside the table.
  fix: Remove the blank line at line 332.
- id: F4
  severity: low
  rule: module-documentation
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-dashboard/docs/modules/ticket/summary/README.md:100
  evidence: Weak point 1 still reads `"S7 depends on S6, which is not locked"`, while `Codebase findings` (line 77), `SOP decisions` (line 317), and `flow.md:119-121` already record that S6 locked at `a215e97` (`origin/feature/s6-integration` `44a5e5d`).
  fix: Note on weak point 1 (and line 381) that S6 locked at `a215e97` and satisfies checks 1–2.
- id: F5
  severity: low
  rule: writing-standard
  path: /Users/mandalika/orca/workspaces/ticketing/ticket-dashboard/docs/modules/ticket/summary/ui.md:97
  evidence: Line 97 lists `"<d> hari <j> jam"` from 24 hours without the `"<d> hari"` case when remaining hours are 0 (unlike the shared S12 formatter in `s12/plan.md:53`, which formats `4320` as `"3 hari"`). Line 119 also has a capitalization typo after a semicolon (`; The category list`).
  fix: Add `"<d> hari"` when remaining hours are 0 in `ui.md:97`, and change `; The` to `. The` in `ui.md:119`.

Coverage: Checked all 7 target files (`README.md`, `ui.md`, `api.md`, `data.md`, `flow.md`, `ADR 0022`, `design-r1.shared.diff`) against FRM-IT-03, S6 locked context (`schema.prisma`, `enums.ts`, `work-data.md`, `work-flow.md`, `work-ui.md`), S12 context (`dashboard-api.md`, `dashboard-ui.md`, `dashboard-flow.md`, `adr-0020.md`, `plan.md`), menu entry rules (`ticket/ui.md`, `assignment/ui.md`, `assignment/README.md`), codebase (`roles.ts`, `permission.ts`, `permissions.ts`, `app.ts`, `sidebar.config.ts`), and repo rules (`feature-design`, `module-documentation`, `backend-dev-flow/references/rules.md`, `frontend-dev-flow/references/rules.md`, `writing-standard.md`). Verified BR1–BR19 ↔ AC1–AC32 mapping, `ui.md` ↔ `api.md` Consumer rule and field sources, arithmetic of AC1–AC17 (Fixture C) and AC24–AC32 (Fixture R), all 6 permission matrix role combinations, resolution-time boundaries, additive contract compatibility, S12 non-conflict, and ADR 0022 ↔ ADR 0020 alignment.
Coverage (owasp.md):
- Idempotency: n/a (five GET read-only endpoints; no mutations, BR19).
- Race conditions: n/a (read-only; one SQL statement per endpoint on one snapshot with one server `now`, `flow.md:60,69`).
- N+1: not found (checked `flow.md:69-99` and `ui.md:61,100`: single SQL statement per endpoint, `EXPLAIN` planned; one poll request for counters and parallel GETs per card).
- A01 Access control / API1 / API5 / API7: found (F1: `ui.md:61` omits `is_system` from `Counter load` permission). Backend gates (`api.md:13-16`), session-only counter scope (BR7, AB2), null-for-hidden counters (BR8, AB3), and IT Admin gate on cards (BR9, AB1) are sound. Tenant isolation n/a (S09); SSRF/API7 n/a (no outbound calls).
- A02 Misconfiguration / API8: not found (GET-only, no CORS/header/debug route change; repo-level gap FS08 noted).
- A03 Supply chain: n/a (no dependency added; no chart library, `ui.md:146`).
- A04 Cryptography: n/a (reuses existing PASETO/SSO session auth).
- A05 Injection: not found (checked `flow.md:69` tagged-template `Prisma.sql`/`Prisma.join`, `api.md:40` strict empty query schemas, `ui.md:68,102` and AB8 plain-text rendering).
- A06 Insecure design / API6: not found (abuse cases AB1–AB9 covered; server-computed counts, averages, and `now`).
- A07 Authentication / API2: not found (all 5 routes require `authenticate`; no auth/session change).
- A08 Data integrity: n/a (read-only; no mutations or activity log writes, R002).
- A09 Logging and alerting: not found (no secrets/PII logged; alerting has no repo rule).
- A10 Exceptional conditions: not found (standard 401/403/422/429 via `AppError`/`errorHandler`, per-card UI error isolation, silent counter fallback).
- API3 Object properties: not found (strict mapped DTOs with counts, averages, category `{id, name, is_active}`, `period_start`, `generated_at`; null for hidden counters; no person/title/requester/email, BR8/BR17/AC9/AC21/AB3/AB5).
- API4 Resource consumption: not found (global rate limiter 100 req/15s in prod, no poll while tab hidden, bounded responses, `tickets (resolved_at)` index, `EXPLAIN` planned; repo-level gap no `statement_timeout`, S22).
- API9 Inventory: not found (all 5 routes under `/api/app/tickets/` documented in `api.md`; Postman update tracked in `README.md:377`).
- API10 Third-party APIs: n/a (no third-party API calls).

Limitations: No shell access per the NO-SHELL rule, so `git` history/diff beyond `design-r1.shared.diff`, `check:workflow`, and live SQL `EXPLAIN` plans could not be executed. `sa-v2.txt` and `s6/work-README.md` were not needed to verify the claims checked above.

## Dispositions (author)

- F1 (medium): accepted. `ui.md` now says that an `is_system` account passes the IT Admin check, and the counter load row names it. Fixed in `d29a86b`.
- F2 (low): accepted. `flow.md` → Time and → Reads state `created_at <= resolved_at`, the pair rule on the `info_requested` rows, and the sum 0 with no pair. Fixed in `d29a86b`.
- F3 (low): accepted. The blank line in the Delta table is gone. Fixed in `d29a86b`.
- F4 (low): accepted. Weak point 1 and `Open questions` record the S6 lock `a215e97`. Fixed in `d29a86b`.
- F5 (low): accepted. `ui.md` adds the "<d> hari" case and fixes the sentence break. Fixed in `d29a86b`.

Candidate lessons: one. A reviewer CLI can stop on an account quota with no verdict. The roster answer then needs a new user answer, not a silent switch. The incident follows the existing rule of `.agents/prompt-review.md` → Ask the reviewer first (L020), so no new lesson is written.
