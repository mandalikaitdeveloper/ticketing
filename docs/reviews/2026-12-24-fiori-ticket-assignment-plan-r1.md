# PLAN review r1: fiori-ticket-assignment

Reviewed commit: fd0e7211 · Base: b09f11d8 · Stage: PLAN round 1 (run in parallel with DESIGN r2 on the same commit)
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high`, `--mode plan --sandbox`, background

Verdict: REVISE. 3 high, 2 medium, 2 low. All accepted. F5 was already fixed in 1a0cd7a0 (DESIGN r2 F1); the others are fixed in the next commit.

## Dispositions

- F1 (high): accepted. T12 Verification follows BR10, AC15, and N7: dialog focus while loading, PIC after load, negative case, no-PIC case, error state. Cause: T12 was written before the DESIGN r1 fix (L233 class); no new lesson.
- F2 (high): accepted. T9 cites `worklist.test.tsx:125-136` (not `work-lists.test.tsx`), lists the "Semua …" combobox queries of `ticket-queue.test.tsx:155-227`, and splits desktop and compact `FilterSelect` props.
- F3 (high): accepted. T10 adapts `ticket-queue.test.tsx:273-295` and `:304-325` with a stubbed container width, and checks AC14 for "Dibuat", "Target", pop-in dates, and "Diperbarui".
- F4 (medium): accepted. N10 defines three worker dispatches with checkpoints for the browser checks.
- F5 (medium): accepted; already fixed in 1a0cd7a0.
- F6 (low): accepted. T16 adds DS-L08 in `design.rules.json`, greps both `planned` forms, and N9 names the ownership change.
- F7 (low): accepted. T7 points to `data-table-grid.tsx:11-19`; T11 checks the search 44px class and the `lg` close; T13 runs `test:ui src/test/ticket`.

Lessons: no new lesson. F2 and F3 are L184 (open a cited test before you cite it) and L055 (grep affected tests); both lessons exist. The miss is recorded here.

## Reviewer reply

Verdict: REVISE
Summary: The plan has three high-severity gaps that break execution or contradict the design: T12 Verification still asserts the obsolete pre-r1 PIC focus behavior (impossible while `SelectForm` is disabled) and drops AC15's negative case; T9 cites `work-lists.test.tsx` instead of the real `WorklistFilters` test `worklist.test.tsx`, misses breaking `"Semua ..."` combobox queries in both test files, and overlooks the shared desktop/compact `FilterSelect` elements in `queue-filters.tsx`; and T10 misses two existing `ticket-queue.test.tsx` tests broken by default pop-in mode while leaving AC14's full-width `"Diperbarui"` alignment unverified. Two medium issues cover missing mid-track worker checkpoints for orchestrator browser checks (T6, T10, T13) and a stale N5 alignment instruction that contradicts T7/N3.

Findings:
- id: F1
  severity: high
  rule: BR10, AC15, feature-plan Checklist (L007)
  path: /tmp/fiori-assign/review/plan-fd0e7211.md:240
  evidence: T12 Verification states `with a pending staff query, the focus after open is in the PIC trigger, not on "Tinggi" (AC15, fails first)`. This contradicts BR10 (`plan-fd0e7211.md:128`), AC15 (`:149`), N7 (`:285-289`), and `ui-fd0e7211.md:639`, which keep `SelectForm` disabled while `staff.isPending` (`assignment-dialog.tsx:303-304`) and place initial focus on the dialog content until the staff list arrives. Because a disabled button cannot hold focus, T12's test as written cannot pass under N7, and T12 omits AC15's negative case (user tabs to another field before the list arrives → focus stays there) and the no-PIC case (`change_priority` without transfer).
  fix: Update T12 Verification so `assignment-dialog.test.tsx` asserts: (1) with a pending staff query, focus lands on the dialog content (not on `"Tinggi"`), then moves to the PIC trigger when the query resolves; (2) negative AC15: if the user moves focus to another control before resolution, focus stays there; (3) without PIC (`change_priority` without transfer), Radix default focus stays; plus the staff-error disabled state.

- id: F2
  severity: high
  rule: feature-plan rule 10 (L184), Ownership rules (L055), BR8, AC13
  path: /tmp/fiori-assign/review/plan-fd0e7211.md:237
  evidence: (1) T9 `Files` and `Verification` cite `apps/web/src/test/ticket/work/work-lists.test.tsx` (`work-lists.test.tsx adapts its trigger text queries`), but `work-lists.test.tsx:1-116` tests `TicketList` ("Tiket Saya") and `TicketAssignmentPage` row menus only—it never renders `WorklistFilters` and has zero combobox queries. The real test file is `apps/web/src/test/ticket/work/worklist.test.tsx:125-134`, which queries `combobox` by `"Semua status"` (`:128,133`) and `"Semua prioritas"` (`:129`); changing `FilterSelect`'s `aria-label` to the field name (N4, `:274-276`) breaks those assertions and leaves AC13 unverified on "Antrean Saya". (2) The same `aria-label` change breaks existing `"Semua ..."` combobox queries in `apps/web/src/test/ticket/ticket-queue.test.tsx:155,158,169-172,177,179,201,223,225,227`, which T9 does not list. (3) T9 says `queue-filters.tsx (desktop props only)`, but `queue-filters.tsx:61-81,90,107-110` reuses one set of `FilterSelect` elements for both the desktop bar (`:90`) and the compact `Dialog` (`:107-110`); since T9 runs before T11 (`T9 → T10 → T11`), enabling the `"Label: value"` prefix on those shared elements leaks into the compact dialog and breaks `ticket-queue.test.tsx:157,176`.
  fix: Replace `work-lists.test.tsx` in T9 with `apps/web/src/test/ticket/work/worklist.test.tsx` (adapt `:128-133` to the field-name `aria-label` and assert AC13's `"Status: ..."` / `"Prioritas: ..."` text on "Antrean Saya"), list adapting the `"Semua ..."` combobox queries in `ticket-queue.test.tsx:155-227`, and note that T9 splits desktop vs compact `FilterSelect` props in `queue-filters.tsx` so the prefix applies only on desktop.

- id: F3
  severity: high
  rule: feature-plan rule 10 (L184), Ownership rules (L055), AC14
  path: /tmp/fiori-assign/review/plan-fd0e7211.md:238
  evidence: Under T7 (`:235`) and N3 (`:267-268`), `DataTable` starts in pop-in mode until `ResizeObserver` measures a positive width above threshold. In `ticket-queue.test.tsx`, `stubFormObservers()` (`ticket.fixture.ts:10-13`) stubs `ResizeObserver` as a no-op, so `QueueRows` always renders in pop-in mode in jsdom. This breaks two existing tests in `ticket-queue.test.tsx` that T10 does not mention: (1) `:273-295` (`AC106`) reads `within(screen.getByRole("table")).getAllByRole("row").slice(1)` and `getAllByRole("cell")[5]?.textContent`, which breaks because pop-in mode produces 4 body rows (2 data + 2 pop-in) and only 5 cells (`0..4`) per assigned data row; (2) `:304-325` (`keeps Aksi after all data columns...`) asserts all 6 unassigned and 9 assigned column headers (`:317,320,323`), whereas pop-in mode renders 4 and 5 headers. (3) For AC14 (`:148`), `"Diperbarui"` is popped in by default in jsdom, so T10's Verification (`date cells and headers carry the end alignment and tabular-nums (AC14)`) cannot verify `"Diperbarui"` header/cell alignment without stubbing a wide container width, and does not check `tabular-nums` on pop-in dates.
  fix: Add to T10 Verification: adapt `ticket-queue.test.tsx:273-295` and `:304-325` (checking pop-in and full-width column orders via a mocked container width / `ResizeObserver`), and explicitly test AC14 across `"Dibuat"` and `"Target"` headers/cells (`justify-end`, `text-right`, `tabular-nums`), pop-in date `tabular-nums`, and `"Diperbarui"` header/cell alignment at a stubbed full-width container.

- id: F4
  severity: medium
  rule: orchestrator O6, feature-plan Verification
  path: /tmp/fiori-assign/review/plan-fd0e7211.md:234,238,241,255-262,331
  evidence: `Execution Context` (`:318,331`) runs `fe` in CLI worker `codex:gpt-6.2-sol` with `"Vitest and tsc only: no database, no REDIS_DB, no server"`. Yet T6 Verification (`:234`) and N2 (`:259-262`) require an orchestrator browser check after T6 (with a possible `focusin` fallback), T10 (`:238`) requires an orchestrator CDP measure, and T13 (`:241`) requires an orchestrator width measure after T10–T12 so the worker can write the measured thresholds (or skip T13). Because `T6 → T14` is planned as one linear `fe` track with no `Outcome: checkpoint` handbacks declared on T6 or T12, a standard O6 worker dispatch (`T6–T14`) cannot execute T13 or react to N2 before finishing the track.
  fix: Declare explicit worker checkpoints/dispatches in T6, T12, and a short note (mirroring `orchestrator` O4): dispatch 1 runs T6 and stops (`Outcome: checkpoint`) for the orchestrator's N2 browser check; dispatch 2 runs T7–T12 (plus any N2 fallback) and stops (`Outcome: checkpoint`) for the orchestrator's CDP measure; dispatch 3 runs T13 (if needed) and T14.

- id: F5
  severity: medium
  rule: BR9, AC14
  path: /tmp/fiori-assign/review/plan-fd0e7211.md:277-278
  evidence: N5 (`:277-278`) states `the queue uses meta.headerClassName and meta.getCellClassName with text-right tabular-nums`. This contradicts T7 (`:235`), N3 (`:270-271`: `The same meta also carries an end alignment for the header content (justify-end) and the cells (text-right)`), and `ui-fd0e7211.md:619`, because `DataTableGrid` renders header text inside `<div className="flex flex-1 items-center gap-1">` (`data-table-grid.tsx:251-257`) and `queue-rows.tsx:101-104` wraps `"Target"` in `<span className="flex flex-wrap items-center gap-2">`, where `text-right` alone does not align flex items to the end.
  fix: Update N5 to specify using the T7/N3 end-alignment column meta (driving `justify-end` in `DataTableGrid` headers and `text-right` on cells), `justify-end` on the `"Target"` flex span, and `tabular-nums` on date cells and pop-in dates.

- id: F6
  severity: low
  rule: DESIGN.md Change Process #2, feature-plan Ownership rules
  path: /tmp/fiori-assign/review/plan-fd0e7211.md:244,293-299,307
  evidence: (1) T16 (`:244`) updates `DS-L08 pop-in line` in `docs/DESIGN.md`, but lists only `docs/design.rules.json (DS-G03 text)`, omitting the mirrored `DS-L08` entry at `docs/design.rules.json:292-298` (`docs/DESIGN.md:978-981` Change Process #2). (2) T16 Verification runs `rg -n "planned \(" docs/modules/ticket/assignment/ui.md`, which catches `:528` (`planned (`) but misses the three `, planned)` annotations at `ui-fd0e7211.md:104,111`. (3) N9 (`:296-298`) offers the user a start-bundle choice to edit the two skill mirrors in T16, while `## Ownership` (`:307`) puts `.agents/skills/` under `Must not write` for `docs`.
  fix: In T16, add `DS-L08` to `docs/design.rules.json`, expand the `ui.md` grep to also match `, planned)` (lines 104 and 111), and note in N9 that choosing the in-branch skill-sync option updates both T16 `Files` and the `docs` Ownership row in the approval commit.

- id: F7
  severity: low
  rule: feature-plan rule 10 (L184), BR5
  path: /tmp/fiori-assign/review/plan-fd0e7211.md:235,239,241
  evidence: (1) T7 `Files` (`:235`) cites `apps/web/src/components/ui/table/table-features.ts (column meta type only)`, whereas `declare module "@tanstack/react-table" { interface ColumnMeta ... }` lives in `apps/web/src/components/ui/table/data-table-grid.tsx:11-19` (`table-features.ts:1-34` has no `ColumnMeta`). (2) T11 Verification (`:239`) says `:164 and :187 adapt to the Sheet`, but `ticket-queue.test.tsx:187-197` never opens the filter dialog/Sheet (it only checks active-filter badges and `"Filter (4)"`); T11 also lists `input-group.tsx` in `Files` yet omits verifying the 44px height on `"Cari tiket"` (`ui-fd0e7211.md:627`) and the `lg`-resize close-and-focus-search behavior (N6, `:283-284`). (3) T13 (`:241`) edits threshold constants and width classes in `queue/` but its Verification runs only `typecheck`, not `bun run --cwd apps/web test:ui src/test/ticket`.
  fix: Move the `(column meta type)` note in T7 from `table-features.ts` to `data-table-grid.tsx` (removing `table-features.ts` if unneeded); in T11 drop `:187` and add checks for the `"Cari tiket"` 44px class and `lg`-resize closing the `Sheet`; in T13 add `bun run --cwd apps/web test:ui src/test/ticket` alongside `typecheck`.

Coverage: Checked `/tmp/fiori-assign/review/plan-fd0e7211.md` (full file, lines 1–339: `## Discovery` BR1–BR11 & AC1–AC16, `## Change brief`, `## Per position`, `## Tasks` T1–T21, Notes N1–N9, `## Ownership`, `## Execution Context`, `## Ledger`), `/tmp/fiori-assign/review/ui-fd0e7211.md` (full file, lines 1–643, focusing on `### Queue`, `### Assign dialog`, and `## Fiori benchmark (2026-12-24)`), `AGENTS.md`, `.agents/skills/feature-plan/SKILL.md` and `templates/plan.md`, `docs/conventions/testing-policy.md`, `docs/ai-development-flow.md`, `docs/team.md`, `docs/qa/README.md`, `docs/prd/README.md`, `docs/DESIGN.md`, `docs/design.rules.json` (DS-G03, DS-L08), `.agents/skills/orchestrator/SKILL.md` and `references/{roster,review-loop}.md`, `docs/reviews/2026-12-24-fiori-ticket-assignment-design-r1.md`, `apps/web/package.json`, `apps/web/vitest.{config,logic.config,ui.config}.ts`, `apps/web/src/test/setup.ts`, cited tests (`ticket-queue.test.tsx`, `work/work-lists.test.tsx`, `work/worklist.test.tsx`, `ticket-list.test.tsx`, `ticket.fixture.ts`, `assignment-dialog.test.tsx`, `data-table-grid.test.tsx`, `data-table-pagination.test.tsx`, `use-column-pinning.test.ts`, `holiday-page.test.tsx`), and touched sources (`components/ui/table/{data,data-table-grid,data-table-pagination,use-column-pinning,table-features,column-pin-control,column-pinning,column-settings}.*`, `components/ui/{sheet,tooltip,input-group}.tsx`, `features/ticket/components/{filter-select,index}.tsx`, `features/ticket/components/queue/{index,queue-filters,queue-rows}.tsx`, `features/ticket/components/table/columns.tsx`, `features/ticket/components/assignment/assignment-dialog.tsx`, `features/ticket/work/components/worklist/worklist-filters.tsx`).
Limitations: Could not run repository-wide grep, CodeGraph, or shell commands due to RULE ZERO (read-only file-view tools only), so I could not exhaustively verify whether any additional files outside `apps/web/src/features/ticket/` import `FilterSelect`, `DataTable`, or `DataTablePagination`, or run Vitest to confirm all unaffected callers empirically.
