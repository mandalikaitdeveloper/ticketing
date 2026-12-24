# CODE branch review r1: fiori-ticket-assignment

Reviewed commit: 684177ae · Base: b09f11d8 · Stage: CODE whole branch round 1 (orchestrator O7)
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high`, `--mode plan --sandbox`, background. Authors: Codex CLI `gpt-6.2-sol` (code), Claude Code Opus (docs).
Diff: `git diff b09f11d8..684177ae -- apps/web docs/DESIGN.md docs/design.rules.json docs/modules docs/prd` and the FE security evidence (1779 lines).

Verdict: APPROVED. 3 low. F1 and F2 accepted and fixed in the next commit (docs only, ARC); F3 accepted as is.

## Dispositions

- F1 (low): accepted. The Known Deviations row names DS-N02 and DS-B05 (the `title` tooltip rules), not DS-N04.
- F2 (low): accepted. `ui.md` states the implemented `min-w-24` and the T13 measure result instead of the pre-build stop condition.
- F3 (low): no change. The `Re-review:` line is the authoritative O7 record and names both scans; `Scope:` and the bullets record the T14 run as it happened (`frontend-security-review`: do not edit the evidence for an identical PASS line).

Note: the first launch of this round was stopped after a few seconds and relaunched, because an unquoted heredoc removed two backticked words from the spec. The verdict above is from the relaunch with the fixed spec.

## Reviewer reply

Verdict: APPROVED
Summary: The integrated branch `feature/fiori-ticket-assignment` at `684177ae` meets `ui.md` (`## Fiori benchmark (2026-12-24)`), all plan rules BR1–BR11 and AC1–AC16 (with browser/CDP evidence in the ledger and AC10/AC16 scheduled for T18 QA black box), and preserves default behavior across all other callers of `DataTable`, `DataTableGrid`, `DataTablePagination`, `FilterSelect`, `TicketRowLink`, and `usePinnedColumnLayout`. No high or medium defects remain; three low documentation/metadata polish items in T16 records and the security evidence header are noted below.

Findings:
- id: F1
  severity: low
  rule: DS-N02, DS-B05
  path: docs/DESIGN.md:975
  evidence: The new Known Deviations row reads `| DS-N04 \`title\` tooltip | \`column-pin-control.tsx\` (pin control on tables that keep it); follow-up for the DataTable Fiori branch |`. In `docs/DESIGN.md:448-484`, `DS-N04` is "Komponen belum ada? Tetap shadcn", whereas `Tooltip` already exists in `components/ui/tooltip.tsx`; the rules prohibiting `title="..."` tooltips and requiring `Tooltip` on icon-only buttons are `DS-N02` (`docs/DESIGN.md:458`) and `DS-B05` (`docs/DESIGN.md:710`).
  fix: Change `DS-N04` to `DS-N02` (or `DS-N02, DS-B05`) in `docs/DESIGN.md:975` when next touching DESIGN records.

- id: F2
  severity: low
  rule: module-documentation
  path: docs/modules/ticket/assignment/ui.md:575,578
  evidence: Under `## Fiori benchmark (2026-12-24)` (now `Status: implemented` at line 537), line 575 still uses pre-build phrasing (`"Tiket" has a lower minimum width than today (\`min-w-44\` at \`queue-rows.tsx:87\`)` — implemented code now uses `min-w-24` at `queue-rows.tsx:90`), and line 578 retains the pre-build contingency (`If the measure of T13 still exceeds the container, the build stops and the user decides which column moves next.`).
  fix: Update lines 575 and 578 to state the implemented width (`min-w-24`) and drop the pre-build T13 stop condition on the next doc touch.

- id: F3
  severity: low
  rule: frontend-security-review
  path: docs/reviews/2026-12-24-fiori-ticket-assignment-fe-security.md:4,59-64
  evidence: While `Status: PASS`, `Re-review:` (`99d30c93`, 35 changed files, matching O7), and all 17 OWASP rows are complete and valid, `Scope:` (line 4) still cites the pre-fix T14 commit `b09f11d8..0fffe9df -- apps/web (20 files)` (before dispatch 5 added `use-initial-pic-focus.ts`, making 21 `apps/web` files), and lines 59–64 still list the T14 test counts (`395/395`, `50/50`) and `"The orchestrator owns the browser recheck for the updated threshold."`
  fix: Keep `Re-review:` as the authoritative O7 scan record; optionally align `Scope:` and the trailing check bullets to the final commit when next editing the file.

Coverage:
- Required reading and review specs checked: `AGENTS.md`, `.agents/skills/frontend-dev-flow/references/rules.md`, `.agents/skills/frontend-code-review/SKILL.md`, `.agents/skills/frontend-security-review/SKILL.md`, `.agents/skills/backend-dev-flow/references/rules/owasp.md`, `.agents/prompt-review.md`, `docs/DESIGN.md` (DS-L08, DS-G01–G06, DS-B01–B06, DS-O01–O06, DS-N01–N05, DS-A01–A05, Known Deviations, Change Process), `docs/design.rules.json` (DS-L08, DS-G03), `docs/conventions/testing-policy.md`, `scripts/check-security-quality.ts`.
- Plan, module docs, PRD, and prior track reviews checked: `/tmp/fiori-assign/review/plan-684177ae.md` (BR1–BR11, AC1–AC16, T1–T21, N1–N10, Ownership, Execution Context, Ledger), `docs/modules/ticket/assignment/ui.md`, `docs/modules/ticket/assignment/README.md`, `docs/prd/README.md`, `docs/reviews/2026-12-24-fiori-ticket-assignment-code-track-r{1,2,3}.md` (noting r1 F3 low remains an accepted follow-up), `docs/reviews/2026-12-24-fiori-ticket-assignment-fe-security.md`.
- Diff and all 21 changed/new `apps/web` files read in full (`/tmp/fiori-assign/review/code-branch-684177ae.diff`, 1779 lines):
  - Shared table primitives & tests: `apps/web/src/components/ui/table/{column-pin-control.tsx,data-table-grid.tsx,data-table-pagination.tsx,data.tsx,use-column-pinning.ts}`, `apps/web/src/test/components/table/{data-table-grid.test.tsx,data-table-pagination.test.tsx,data-table-pop-in.test.tsx,use-column-pinning.test.ts}`.
  - Ticket queue, assignment dialog, filter select, worklist & tests: `apps/web/src/features/ticket/components/assignment/{assignment-dialog.tsx,use-initial-pic-focus.ts}`, `apps/web/src/features/ticket/components/filter-select.tsx`, `apps/web/src/features/ticket/components/queue/{index.tsx,queue-filters.tsx,queue-rows.tsx}`, `apps/web/src/features/ticket/components/table/columns.tsx`, `apps/web/src/features/ticket/work/components/worklist/worklist-filters.tsx`, `apps/web/src/test/ticket/{assignment-dialog.test.tsx,assignment-permissions.test.tsx,ticket-queue.test.tsx}`, `apps/web/src/test/ticket/work/worklist.test.tsx`.
- Supporting primitives and unaffected callers checked for regressions: `apps/web/src/components/ui/{sheet,tooltip,input-group,input,select,button,badge,dialog}.tsx`, `apps/web/src/components/ui/table/{column-pinning.ts,column-settings.tsx}`, `apps/web/src/app/(application)/ticket/assignment.tsx`, `apps/web/src/components/layout/sidebar.config.ts`, `apps/web/src/features/ticket/{use.ticket.ts,components/index.tsx}`, `apps/web/src/features/ticket/work/components/worklist/worklist-rows.tsx`, `apps/web/src/features/{activity-log,category,department,holiday}/components/index.tsx`.
- Integration verification: mapped every BR1–BR11 and AC1–AC16 to code, automated tests, orchestrator CDP/browser ledger evidence (AC1–AC3, N2/AC4), or T18 QA black box (AC10, AC16); verified `DESIGN.md` ↔ `design.rules.json` alignment on DS-G03 and DS-L08, `ui.md` thresholds (1100 px / 835 px) ↔ `queue-rows.tsx:29-30`, PRD row (`qa`, `Next: QA`), and absence of remaining `"planned"` markers for this plan in `ui.md`.

### Coverage (owasp.md)
- Idempotency: n/a — no backend or `@ticketing/shared` mutation schema changed; existing assignment mutations use server `version` checks and `submitting.current`/`busy` guards (`assignment-dialog.tsx:112,216,243`), with no `idempotency_key` contract.
- Race conditions: not found — checked `use-initial-pic-focus.ts:7-24` (pending staff query vs user focus move and post-422 submit failure), `queue-filters.tsx:56-68` (Sheet pending state vs `matchMedia` resize), and fixed per-view pop-in thresholds (`queue-rows.tsx:29-30`) preventing width oscillation; no data-write race introduced.
- N+1: not found — checked `data-table-grid.tsx:84-90` (pop-in renders from already-loaded `row.getAllCells()` with zero per-row API calls) and `queue-filters.tsx:49` (single shared `useTicketStaffOptions` query).
- A01 Access control / API1 / API5 / API7: not found — checked `/ticket/assignment` route guard (`assignment.tsx:13`, `ticketReadAll`), sidebar `perm:` (`sidebar.config.ts:81`, `ticketReadAll`), `RowActions` permission + `allowed_actions` gates (`queue-rows.tsx:39-44`), and `useTicketStaffOptions` endpoint split (`use.ticket.ts:32-41`, `personRead` vs `ticketAssign`); no user-supplied URL fetch or redirect added; tenant isolation n/a (S09).
- A02 Misconfiguration / API8: n/a — no transport, CORS, header, Vite, or server config changed (existing FS08 note on web CSP unchanged).
- A03 Supply chain: n/a — no `package.json` or lockfile change.
- A04 Cryptography: n/a — no token, cookie, or cryptographic code changed.
- A05 Injection: not found — all changed labels, filter triggers (`filter-select.tsx:21`), pop-in values (`data-table-grid.tsx:128-133`), and stretched card links (`columns.tsx:10-18`, typed TanStack Router params) render via React text; no `dangerouslySetInnerHTML`, no print builder changes.
- A06 Insecure design / API6: not found — presentation/layout/focus changes only; existing authorization, `allowed_actions`, and `version` boundaries stay intact.
- A07 Authentication / API2: n/a — no authentication, refresh, or SSO session flow changed.
- A08 Data integrity: not found — `QueueFilters` bottom `Sheet` applies only existing URL filter fields (`status`, `type`, `priority`, `assignee_id`) with `page: 1` on `"Terapkan"`; mutation payloads and version guards in `assignment-dialog.tsx` are unchanged.
- A09 Logging and alerting: n/a — no logging or alerting code added or changed.
- A10 Exceptional conditions: not found — 401 staff lookup still propagates to the error boundary (`use.ticket.ts:39`, `assignment-permissions.test.tsx:107-118`), staff 403/500 renders fixed Indonesian fallback (`queue-filters.tsx:96`, `assignment-dialog.tsx:314`), and 422/409/404 handling in `assignment-dialog.tsx` is preserved.
- API3 Object properties: not found — no request or response DTO or field mapping changed.
- API4 Resource consumption: not found — server-side paging (`pageLengths`, `take`) unchanged; `popIn` disables virtualization only when active on paged rows (20/page in queue), and `ResizeObserver` disconnects on unmount (`data.tsx:145`, `use-column-pinning.ts:168`).
- API9 Inventory: n/a — no API or web route added or removed.
- API10 Third-party APIs: n/a — no third-party API calls added or changed.

Limitations:
- Read-only review without shell or terminal execution (RULE ZERO): relied on orchestrator O7 evidence on `99d30c93` (identical code to `684177ae`) for `apps/web` gate (`check:conventions`, `check:arch`, `typecheck`, `test:logic` 857/857), `test:ui` (791/791), `verify-greps.ts` (0 hits), `check-parity --strict` (0 error/warn), `check:security` (`PASS`, 35 files), and CDP browser measurements/focus walk.
- Could not run a repo-wide grep for all `DataTable`/`FilterSelect`/`TicketRowLink` references; verified all known callers by direct file reads and relied on `tsc` passing (required `allLabel` prop on `FilterSelect` guarantees no un-updated caller remains).
