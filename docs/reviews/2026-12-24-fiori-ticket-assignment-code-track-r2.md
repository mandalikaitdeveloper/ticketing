# CODE track review r2: fiori-ticket-assignment (track fe)

Reviewed commit: ad693fa8 (delta `0e2c232b..ad693fa8`) · Base: b09f11d8 · Stage: CODE track round 2
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high`, `--mode plan --sandbox`, background. Builder: Codex CLI `gpt-6.2-sol`.

Verdict: REVISE. Round 1 F1, F2, F4 fixed. 2 medium new in the delta, both accepted.

## Dispositions

- r2 F1 (medium): accepted. Confirmed by the orchestrator: `bun .agents/skills/frontend-verify/scripts/verify-greps.ts` reports `[6d] FD05` at `assignment-dialog.test.tsx:81` (`client.prefetchQuery`). Fix dispatch 5.
- r2 F2 (medium): accepted. The F4 fix took `assignment-dialog.tsx` to 401 lines (F003 warning; 379 at base). Fix dispatch 5 extracts one cohesive piece.

Lessons: r2 F1 — the worker ran the gate but not `verify-greps.ts`, which scans test files for FD05 too. The fix specs of this run name `verify-greps.ts` from now on. Candidate lesson at the end of the run.

## Reviewer reply

Verdict: REVISE
Summary: Round 1 findings F1, F2, and F4 are fixed cleanly and covered by regression tests, with no behavioral defects introduced in `filter-select.tsx`, `data-table-grid.tsx`, or the focus lifecycle of `assignment-dialog.tsx`. However, the Round 2 delta introduces two medium gate/convention issues: the new test in `assignment-dialog.test.tsx` calls the deprecated `client.prefetchQuery` (which fails `verify-greps.ts` check `6d`), and the 4 added lines in `assignment-dialog.tsx` push it over the 400-line `F003`/`FA08` limit to 401 lines.

Findings:
- id: F1
  severity: medium
  rule: FD05, verify-greps 6d
  path: apps/web/src/test/ticket/assignment-dialog.test.tsx:81
  evidence: Line 81 adds `await client.prefetchQuery(personQueries.staff(true));`. In `.agents/skills/frontend-verify/scripts/verify-greps.ts:93-99`, check `6d` scans all of `apps/web/src/` (including `src/test/`, with no `exclude: isTest`) for `ensureQueryData|prefetchQuery|fetchQuery|prefetchInfiniteQuery|fetchInfiniteQuery|ensureInfiniteQueryData` and exits `1`, blocking `frontend-verify` step 6.
  fix: Replace `await client.prefetchQuery(personQueries.staff(true));` with `await client.query(personQueries.staff(true));` (matching `apps/web/src/app/(application)/ticket/assignment.tsx:18`) and re-run `bun .agents/skills/frontend-verify/scripts/verify-greps.ts`.

- id: F2
  severity: medium
  rule: FA08, F003
  path: apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:1
  evidence: The Round 2 delta adds 4 lines to `assignment-dialog.tsx` (lines 117-120 and 305-312), pushing `sf.getEndLineNumber()` from 397 lines at `0e2c232b` (379 at base `b09f11d8`) to 401 lines and introducing a new `F003` warning in `bun run --cwd apps/web check` (`Component file is 401 lines (limit 400)`). Per `.agents/skills/frontend-code-review/SKILL.md` ("A `warn` line (F003, F005, F006) in a changed file is 🟡 at least") and `FA08` (SHOULD ≤ 400 lines without a reason comment), a newly introduced `F003` warning in a changed file requires a fix.
  fix: Extract a small cohesive piece from `assignment-dialog.tsx` into a sibling module under `apps/web/src/features/ticket/components/assignment/` (for example, `keepInputVisible` and a `useInitialPicFocus` hook, or a form section per `frontend-ui` FA08) so `assignment-dialog.tsx` is comfortably under 400 lines and `bun run --cwd apps/web check` reports `0 error, 0 warn`.

Coverage:
- Round 1 dispositions verified against delta `/tmp/fiori-assign/review/code-track-r2-delta.diff` (`0e2c232b..ad693fa8`, 183 lines) and `/tmp/fiori-assign/review/code-track-r1.out`:
  - F1 fixed: `apps/web/src/features/ticket/components/filter-select.tsx` (full file) falls back to `allLabel` when `labels[value]` is missing; verified against callers `queue-filters.tsx` and `worklist-filters.tsx` plus new desktop and compact Sheet test in `apps/web/src/test/ticket/ticket-queue.test.tsx` (full file, lines 242-254).
  - F2 fixed: `apps/web/src/components/ui/table/data-table-grid.tsx` (full file, lines 125-136) places the `aria-hidden="true"` `" · "` separator inside `<dd>` so every `dl > div` contains strictly `<dt>` and `<dd>`, verified against `columns.tsx` and updated assertions in `apps/web/src/test/components/table/data-table-pop-in.test.tsx` (full file, lines 35-49).
  - F4 fixed: `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx` (full file, lines 116-121 and 302-314) clears `dialogContent.current` when PIC is already enabled on open, on `DialogContent` blur (`dialog.tsx` verified to forward `onBlur` cleanly), and once `!picDisabled` settles; verified with the cached-staff failed-submit test in `apps/web/src/test/ticket/assignment-dialog.test.tsx` (full file, lines 79-108).
  - F3 disposition accepted as rejected follow-up (unchanged in delta).
- Rules and gates checked against the delta: `.agents/skills/frontend-dev-flow/references/rules.md`, `.agents/skills/frontend-code-review/SKILL.md`, `.agents/skills/frontend-ui/SKILL.md`, `docs/conventions/frontend-check-conventions.md`, `apps/web/scripts/check-conventions.ts`, `apps/web/scripts/conventions/f003-component-line-limit.ts`, `.agents/skills/frontend-verify/scripts/verify-greps.ts` (checks 6a-6i audited manually on every added line), `apps/web/src/components/ui/{dialog,select}.tsx`, `apps/web/src/features/department/person/person.queries.ts`, and `apps/web/src/app/(application)/ticket/assignment.tsx`.
- Delta security/integrity check (`owasp.md`): no auth, permission, API transport, mutation payload, storage, or injection surface changed in `0e2c232b..ad693fa8` (presentation/focus/test delta only; no regressions in idempotency, races, N+1, or A01-A10 / API1-API10).

Limitations:
- Read-only review without shell access (RULE ZERO): could not execute `bun .agents/skills/frontend-verify/scripts/verify-greps.ts`, `bun run --cwd apps/web check`, or Vitest suites directly; relied on builder evidence for test/gate pass counts and verified `verify-greps.ts` `6d` and `f003-component-line-limit.ts` by reading their source and matching against the delta.
