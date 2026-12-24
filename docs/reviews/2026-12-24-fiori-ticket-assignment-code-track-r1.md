# CODE track review r1: fiori-ticket-assignment (track fe)

Reviewed commit: 0e2c232b (branch feature/fiori-ticket-assignment-fe) · Base: b09f11d8 · Fork: 762ceed3 · Stage: CODE track round 1
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high`, `--mode plan --sandbox`, background. Builder: Codex CLI `gpt-6.2-sol` (other model family).
Diff: `git diff b09f11d8..0e2c232b -- apps/web docs/reviews/2026-12-24-fiori-ticket-assignment-fe-security.md` (1477 lines)

Verdict: REVISE. 2 medium, 2 low. F1, F2, F4 accepted; F3 rejected as a follow-up.

## Dispositions

- F1 (medium): accepted. Confirmed: the base `filter-select.tsx` used `<SelectValue placeholder={label} />`; the T9 version renders `labels[value]` without a fallback, so a pending staff query with `assignee_id` reads "Staf IT: undefined". Fix dispatch 4.
- F2 (medium): accepted. The separator `span` sits directly in `dl > div` (`data-table-grid.tsx:128`); HTML allows only `dt`, `dd`, and script-supporting elements there. Fix dispatch 4.
- F3 (low): rejected for this branch, follow-up. No caller combines `popInThreshold` with the column-settings toolbar (`QueueRows` passes `renderToolbar={() => null}`), so no screen shows the wrong checkbox state. The PR text lists it with the pin control `title` attribute for the DataTable Fiori branch.
- F4 (low): accepted. The scenario holds: `dialogContent.current` stays set after the first focus, so a failed submit with the focus on the dialog background moves the focus to PIC again. Fix dispatch 4.

Lessons: F1 is a new instance: a change from `placeholder` to explicit `SelectValue` children lost the fallback for a value without a label. Recorded at the end of the run with `lessons-learned` when a lesson id is free (the lessons-fold branch is open).

## Reviewer reply

Verdict: REVISE
Summary: Most of the Fiori queue, table pop-in, scroll-padding, Sheet, pagination Tooltip, and PIC focus changes match the design and plan cleanly, with solid test coverage and no regressions for existing `DataTable` callers. Two medium bugs need fixes before merge: `FilterSelect` renders literal `"undefined"` while staff options load with an active `assignee_id` filter, and the pop-in row places a `<span>` directly inside `dl > div` in violation of HTML description-list semantics.

Findings:
- id: F1
  severity: medium
  rule: FU08, BR8
  path: apps/web/src/features/ticket/components/filter-select.tsx:20
  evidence: Line 20 renders `<SelectValue>{value ? `${prefix ? `${label}: ` : ""}${labels[value]}` : allLabel}</SelectValue>`. When `/ticket/assignment?view=assigned&assignee_id=<uuid>` loads with `canListStaff === true` and `staff.isPending === true`, `queue-filters.tsx:79` sets `unlistedAssignee` to `false` and `queue-filters.tsx:91-93` passes `value={assignee_id}`, `labels={{}}`, and `allLabel="Memuat staf IT..."`. Because `value` is truthy and `labels[value]` is `undefined`, the trigger renders `"Staf IT: undefined"` on desktop and `"undefined"` inside the compact `Sheet` instead of the previous `"Memuat staf IT..."` placeholder fallback.
  fix: Look up `const selected = value ? labels[value] : undefined;` and render `<SelectValue>{selected ? `${prefix ? `${label}: ` : ""}${selected}` : allLabel}</SelectValue>`. Add a test in `apps/web/src/test/ticket/ticket-queue.test.tsx` (or `assignment-permissions.test.tsx`) with a pending staff query and `assignee_id` in `query` asserting the trigger shows `"Memuat staf IT..."` and not `"undefined"`.

- id: F2
  severity: medium
  rule: FU05, WCAG 1.3.1
  path: apps/web/src/components/ui/table/data-table-grid.tsx:128
  evidence: Inside `<dl>` (lines 125-136), each `<div key={cell.id}>` renders `{index > 0 && <span aria-hidden="true"> · </span>}` as a direct child alongside `<dt>` and `<dd>`. Per the HTML Living Standard (`<dl>` and `<div>` as a child of `<dl>`), a `<div>` inside `<dl>` may only contain `<dt>`, `<dd>`, and script-supporting elements (`<script>`, `<template>`). A sibling `<span>` directly under `dl > div` breaks description-list semantics and fails HTML/axe `definition-list` validation.
  fix: Move the decorative separator inside `<dd>` (trailing `{index < popInCells.length - 1 && <span aria-hidden="true"> · </span>}` after `flexRender(...)`) or inside `<dt>` (leading `{index > 0 && <span aria-hidden="true" className="font-normal"> · </span>}` before `{label}`), so every `dl > div` contains only `<dt>` and `<dd>`. Update `apps/web/src/test/components/table/data-table-pop-in.test.tsx` to assert that every `dl > div` has only `DT` and `DD` element children.

- id: F3
  severity: low
  rule: FU01
  path: apps/web/src/components/ui/table/data.tsx:258-271
  evidence: `data.tsx:258-260` builds `gridVisibility` with all `popInColumnIds` set to `false` and passes `columnVisibility: gridVisibility` to `useTable` (`data.tsx:271`). In `apps/web/src/components/ui/table/column-settings.tsx:88-90`, `ColumnSettings` reads `column.getIsVisible()` and calls `column.toggleVisibility(!!val)`. For any `DataTable` caller that passes `popInThreshold` without hiding the default toolbar (`renderToolbar={() => null}`), pop-in columns appear unchecked while `popIn` is active and clicking their checkbox passes `true` to `onColumnVisibilityChange`, leaving `gridVisibility[id]` stuck at `false` so the user cannot hide them in pop-in mode. (`QueueRows` hides the toolbar today, and callers without `popInThreshold` are unaffected.)
  fix: Pass the user's `columnVisibility` state (or an `isColumnVisible` lookup backed by `columnVisibility`) to `ColumnSettings` so checkboxes reflect and toggle user visibility independently of temporary pop-in hiding.

- id: F4
  severity: low
  rule: BR10, FT05
  path: apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx:116-120
  evidence: `onOpenAutoFocus` (`assignment-dialog.tsx:304-310`) assigns `dialogContent.current = event.target` even when PIC is already enabled and focused on open, and the `useEffect` (`:116-120`) never clears `dialogContent.current` after initial focus settles. Scenario: dialog opens with cached staff (PIC focused, `dialogContent.current` still set), user submits (`busy` -> `true`, `picDisabled` -> `true`), clicks empty dialog background while waiting (`document.activeElement === dialogContent.current`), and submit fails with 422 (`busy` -> `false`, `picDisabled` -> `false`) -> the effect fires again and jumps focus back to PIC.
  fix: Only store `dialogContent.current = event.target` in `onOpenAutoFocus` when `pic` is not yet enabled, and clear `dialogContent.current = null` inside the `useEffect` as soon as `!picDisabled` settles so the effect is strictly one-shot for initial open.

Coverage:
- Docs and specs checked: `AGENTS.md`, `docs/product-context.md`, `.agents/skills/frontend-dev-flow/references/rules.md`, `docs/DESIGN.md` (DS-L08, DS-G01..G06, DS-B05, DS-O01, DS-O03, DS-N01..N04, DS-W04, DS-A01..A05, DS-C01..C08, Known Deviations), `docs/conventions/testing-policy.md`, `.agents/skills/frontend-code-review/SKILL.md`, `.agents/skills/frontend-security-review/SKILL.md`, `.agents/skills/backend-dev-flow/references/rules/owasp.md`, `docs/modules/ticket/assignment/ui.md` (`## Fiori benchmark (2026-12-24)`), `docs/modules/ticket/assignment/README.md`, `/tmp/fiori-assign/review/plan-762ceed3.md` (BR1–BR11, AC1–AC16, T6–T14, N1–N10, Ownership), `.agents/skills/frontend-verify/scripts/verify-greps.ts`, `apps/web/scripts/check-conventions.ts` (`f003`, `f008`, `_shared`).
- Changed and new files read in full (21 files): `apps/web/src/components/ui/table/column-pin-control.tsx`, `apps/web/src/components/ui/table/data-table-grid.tsx`, `apps/web/src/components/ui/table/data-table-pagination.tsx`, `apps/web/src/components/ui/table/data.tsx`, `apps/web/src/components/ui/table/use-column-pinning.ts`, `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx`, `apps/web/src/features/ticket/components/filter-select.tsx`, `apps/web/src/features/ticket/components/queue/index.tsx`, `apps/web/src/features/ticket/components/queue/queue-filters.tsx`, `apps/web/src/features/ticket/components/queue/queue-rows.tsx`, `apps/web/src/features/ticket/components/table/columns.tsx`, `apps/web/src/features/ticket/work/components/worklist/worklist-filters.tsx`, `apps/web/src/test/components/table/data-table-grid.test.tsx`, `apps/web/src/test/components/table/data-table-pagination.test.tsx`, `apps/web/src/test/components/table/data-table-pop-in.test.tsx`, `apps/web/src/test/components/table/use-column-pinning.test.ts`, `apps/web/src/test/ticket/assignment-dialog.test.tsx`, `apps/web/src/test/ticket/assignment-permissions.test.tsx`, `apps/web/src/test/ticket/ticket-queue.test.tsx`, `apps/web/src/test/ticket/work/worklist.test.tsx`, `docs/reviews/2026-12-24-fiori-ticket-assignment-fe-security.md`.
- Supporting primitives and other callers read: `apps/web/src/components/ui/{sheet,tooltip,input-group,input,select,dialog,button,tabs,badge}.tsx`, `apps/web/src/components/ui/form/select.tsx`, `apps/web/src/components/ui/table/{column-settings.tsx,column-pinning.ts,column-order.ts,table-features.ts}`, `apps/web/src/app/(application)/ticket/assignment.tsx`, `apps/web/src/components/layout/sidebar.config.ts`, `apps/web/src/features/ticket/{use.ticket.ts,ticket.labels.ts,components/status-pill.tsx,components/index.tsx}`, `apps/web/src/features/ticket/work/components/worklist/worklist-rows.tsx`, `apps/web/src/features/{activity-log,category,department,holiday}/components/index.tsx`.

### Coverage (owasp.md)
- Idempotency: n/a — no backend or `@ticketing/shared` mutation contract changed; scenario checked: rapid double submit in `assignment-dialog.tsx` remains gated by `submitting.current`, `busy`, and server `version` check (no `idempotency_key` in affected shared schemas).
- Race conditions: not found (data writes) — scenario checked: `assignment-dialog.tsx` slow staff query vs user focus move (BR10/AC15) and `queue-filters.tsx` Sheet draft vs `matchMedia` resize drop pending state without calling `update`; fixed container-width pop-in threshold avoids show-hide oscillation (low UI focus-lifecycle edge case logged as F4).
- N+1: not found — scenario checked: rendering 20 pop-in rows in `Sudah Ditugaskan` reads only loaded `row.getAllCells()` data with zero per-row API calls; `QueueFilters` reuses the single `useTicketStaffOptions` query.
- A01 Access control / API1 / API5 / API7: not found — checked `/ticket/assignment` route `beforeLoad` (`ticketReadAll`), sidebar `perm` (`ticketReadAll`), `RowActions` `usePermissions()` + `allowed_actions` gates, and `useTicketStaffOptions` permission split (`personRead` vs `ticketAssign`); no outbound user-URL fetch or redirect added; tenant isolation n/a (S09).
- A02 Misconfiguration / API8: n/a — no transport, CORS, header, or server config changed (existing FS08 note on web CSP unchanged).
- A03 Supply chain: n/a — no dependency or lockfile changed.
- A04 Cryptography: n/a — no token, cookie, or cryptographic code changed.
- A05 Injection: not found — all new/changed labels, filter triggers, pop-in values, and ticket links render as React text or typed TanStack Router params; no `dangerouslySetInnerHTML`, no print builder changes.
- A06 Insecure design / API6: not found — presentation-only change preserving existing permission, `allowed_actions`, and `version` guards; no new business flow.
- A07 Authentication / API2: n/a — no authentication, refresh, or session bootstrap code changed.
- A08 Data integrity: not found — `QueueFilters` Sheet applies only existing query filter fields via `update(pending)` and `page: 1`; dialog mutation payloads and `version` checks are unchanged.
- A09 Logging and alerting: n/a — no logging or alerting code added or changed.
- A10 Exceptional conditions: not found — staff load 401 still propagates to error boundary (`use.ticket.ts:39`), staff 403/500 renders fixed Indonesian fallback (`"Staf IT tidak dapat dimuat."`), and mutation error handling in `assignment-dialog.tsx` is unchanged.
- API3 Object properties: not found — no request or response DTO or field mapping changed.
- API4 Resource consumption: not found — paging (`pageLengths`, `take`) unchanged; pop-in disables virtualization only when `popIn` is active on already-paged rows (20 per page in queue).
- API9 Inventory: n/a — no route added or removed.
- API10 Third-party APIs: n/a — no third-party API calls added or changed.

Limitations:
- Read-only review without shell access (RULE ZERO): could not execute `bun run --cwd apps/web check`, `verify-greps.ts`, `test:ui`, or `git grep` across the entire repo; relied on orchestrator evidence for test/typecheck/parity/security runs and CDP browser measurements, and inspected known `DataTable` and `FilterSelect` callers by direct file reads.
- Could not inspect `@tanstack/table-core` source inside `node_modules` without directory listing/search to confirm whether `row.getAllCells()` in TanStack Table 9 applies `columnOrder` when columns are reordered (today `QueueRows` passes `enableReorder={false}`).
