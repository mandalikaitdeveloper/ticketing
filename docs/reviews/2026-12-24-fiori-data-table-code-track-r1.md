# CODE track review r1: fiori-data-table (track fe)

Reviewed commit: 0b207495 · Base: 4c3717e7 · Fork: 66d1af0d · Stage: CODE (track fe, Standard: per plan T17)
Builder: Codex CLI 0.179.0, `gpt-6.2-sol` (effort medium)
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high` (effort high in the model id), `--mode plan --sandbox`, background, three slices in parallel (`/tmp/fiori-data-table/review/run-review.sh`)

| Slice | Files | Verdict |
|---|---|---|
| S1 | `components/ui/table/` (6) and their tests (4) | REVISE: 1 medium, 1 low |
| S2 | Kategori, Hari Libur, Log Aktivitas (5), their tests (3), the FE security evidence file | APPROVED: 1 low |
| S3 | Tiket Saya, Antrean Saya, Penugasan (4) and their tests (5) | APPROVED: 1 low |

## Dispositions

- S1-F1 (medium): accepted. Every pin focus and tooltip test uses `renderTable` with `enableReorder={false}` (`data-table-grid.test.tsx:254`), so the header never remounts and the `data-pin-focus-return` path (`column-pin-control.tsx:37-47,63-69`) never runs. Fix: tests with `enableReorder` on for pin, pin right, and unpin.
- S1-F2 (low): accepted. Radix calls `onCloseAutoFocus` also after an outside dismissal and then skips the trigger focus; `markFocusReturn` at `column-pin-control.tsx:60` leaves `returning` set, so the next Tab onto the trigger keeps the tooltip closed. Fix: skip the mark after an outside dismissal.
- S2-F1 (low): accepted. `category/components/index.tsx:20` cites the pre-D2 472 px; the post-D2 measure is 557 px.
- S3-F1 (low): accepted. The requester cell and `departmentLabel` repeat `queue-rows.tsx:84-96` in `worklist-rows.tsx:64,101-106`; AGENTS.md coding guideline 3 moves a second use to a shared place. Fix: one shared cell under `features/ticket/components/`.

Fix dispatch: `/tmp/fiori-data-table/fe/spec-4.txt`. Round 2 reviews only the delta since 0b207495 and these findings.

Candidate lessons: S1-F1 is a test that skips the default prop path of the shared component (the remount happens only with the default `enableReorder`). Checked in `lessons-learned find` after the fix.

## Reviewer reply S1

Verdict: REVISE
Summary: G1 text sizing, G2 `meta.date`, G4 pop-in pin exclusion/persistence, and G5 `ColumnSettings` visibility are implemented cleanly without regressions for callers that omit `popInThreshold` or `meta.date`. One medium gap remains: the G3 pin-tooltip tests run with `enableReorder={false}`, so the remount focus-return suppression path (`dataset.pinFocusReturn`, `onFocusCapture`, and remount trigger lookup) is never executed by any test.

Findings:
- id: S1-F1
  severity: medium
  rule: FQ02, G3
  path: apps/web/src/test/components/table/data-table-grid.test.tsx:251-255
  evidence: `renderTable` hardcodes `enableReorder={false}` (`:254`). In `apps/web/src/components/ui/table/data-table-grid.tsx:167,222-225,249,254`, `enableReorder={false}` keeps `canDrag` false so `ColumnHeader` always renders a plain `<th>` and never swaps between `<Reorder.Item as="th">` and `<th>` on pin or unpin. Consequently, in both G3 tooltip tests (`data-table-grid.test.tsx:287-314`) and the focus-return test (`:273-286`), `ColumnPinControl` never remounts and `triggerRef.current?.isConnected` (`column-pin-control.tsx:61`) is always `true`. The new remount suppression logic (`column-pin-control.tsx:37-47` reading/clearing `dataset.pinFocusReturn` in `onFocusCapture`, `onPointerEnter`, and `onBlur`; `:63-69` marking and focusing the remounted trigger) is completely untested even though `enableReorder` defaults to `true` (`data.tsx:120`) on all tables with pin controls. `onPointerEnter` clearing the mark and the `(pin kanan)` tooltip text are also untested.
  fix: Add or update the G3 tooltip focus-return test to render with `enableReorder={true}` (default), assert the trigger DOM node remounts on both pin (`Pin kiri` / `Pin kanan`) and unpin (`Lepas pin`), assert focus returns to the new trigger with no tooltip open (`expect(screen.queryByRole("tooltip")).toBeNull()`), and verify both `blur` + `focus` and `pointerEnter` + `pointerMove` clear `data-pin-focus-return` and reopen the tooltip with the updated text (`Atur pin Kode (pin kiri)`, `(pin kanan)`, and `Atur pin Kode`).
- id: S1-F2
  severity: low
  rule: DS-B05, BR6
  path: apps/web/src/components/ui/table/column-pin-control.tsx:59-61
  evidence: `<Popover>` uses default `modal={false}` (`PopoverContentNonModal` in `@radix-ui/react-popover/dist/index.mjs:203-224`). When a user opens the pin popover and dismisses it by clicking outside (e.g., on a table cell), Radix sets `hasInteractedOutsideRef.current = true`, invokes `props.onCloseAutoFocus`, and skips `triggerRef.current?.focus()`. Because `:60` unconditionally calls `tip.markFocusReturn()`, `returning.current` stays `true` while the trigger is unfocused; the next keyboard `Tab` onto that pin button suppresses the tooltip until the user blurs and refocuses or hovers it.
  fix: Track outside dismissal via `onInteractOutside` (ignoring clicks inside `triggerRef.current`), clear it in `onCloseAutoFocus`, and skip `tip.markFocusReturn()` when the popover closed via an outside interaction.

Coverage: Read in full: `AGENTS.md`, `.agents/skills/frontend-dev-flow/references/rules.md`, `docs/DESIGN.md` (DS-L08, DS-G01..G06, DS-B05, DS-A03, DS-N01..N04, Typography, Known Deviations), `docs/conventions/testing-policy.md`, `.agents/skills/frontend-code-review/SKILL.md`, `/tmp/fiori-data-table/review/plan-393e9f02.md` (BR1–BR9, AC1–AC16, G1–G7, D1–D3, T6–T16, N1–N8, Ledger), `docs/modules/{category,holiday,department,ticket,ticket/work}/ui.md`, `/tmp/fiori-data-table/review/code-track-s1-0b207495.diff`, and all 10 slice files (`column-pin-control.tsx`, `column-settings.tsx`, `data-table-grid.tsx`, `data-table-pagination.tsx`, `data.tsx`, `sortable.tsx`, `column-settings.test.tsx`, `data-table-grid.test.tsx`, `data-table-pop-in.test.tsx`, `table-container.fixture.ts`), plus supporting primitives (`use-tooltip-focus-return.ts`, `tooltip.tsx`, `popover.tsx`, `button.tsx`, `column-pinning.ts`, `use-column-pinning.ts`, `table-features.ts`, `column-order.ts`, `export.ts`, `queue-rows.tsx`, and installed `@radix-ui/react-popover` / `@radix-ui/react-tooltip`).
Limitations: Read-only review without shell access; did not run tests, typecheck, convention scripts, or browser verification (relied on orchestrator evidence for those outputs) and did not inspect files outside slice S1 except the supporting primitives listed above.

## Reviewer reply S2

Verdict: APPROVED
Summary: Slice S2 implements the Kategori, Hari Libur, and Log Aktivitas table changes, their page tests, and the frontend security evidence file cleanly with no high or medium findings. One low finding remains: the Kategori threshold comment still cites the pre-D2 472 px measurement instead of the post-D2 557 px measurement, while the threshold constant 632 stays safely above both.

Findings:
- id: S2-F1
  severity: low
  rule: G7
  path: apps/web/src/features/category/components/index.tsx:20
  evidence: Line 20 reads `// CDP on 2026-12-25 measured a 472 px full-mode minimum with 12 px text and long rows.` That 472 px figure was measured at `96101725` when the Kategori row buttons wrapped (`flex-wrap`). After T15 applied decision D2 (`whitespace-nowrap` on the action button row in `apps/web/src/features/category/components/table/columns.tsx:51`), the post-T15 CDP measure at `0b207495` recorded a 557 px full-mode minimum (`/tmp/fiori-data-table/review/plan-393e9f02.md:472`). `CATEGORY_POP_IN_THRESHOLD = 632` still prevents overflow (`557 <= 632`, decision D3), but the comment understates the actual minimum by 85 px and could mislead future threshold tuning.
  fix: Update the comment at `apps/web/src/features/category/components/index.tsx:20` to `// CDP on 2026-12-25 measured a 557 px full-mode minimum with 12 px text and long rows.`

Coverage: Checked `/tmp/fiori-data-table/review/plan-393e9f02.md` (BR1–BR9, AC1–AC16, G1–G7, Per screen, D1–D3, T6–T16, N1–N8, ledger), `/tmp/fiori-data-table/review/code-track-s2-0b207495.diff`, `AGENTS.md`, `.agents/skills/frontend-dev-flow/references/rules.md`, `docs/DESIGN.md` (DS-L08, DS-G01–G06, DS-B05, DS-A03, DS-N01–N04), `docs/conventions/testing-policy.md`, `.agents/skills/frontend-code-review/SKILL.md`, `.agents/skills/frontend-security-review/SKILL.md`, `scripts/check-security-quality.ts`, and `docs/modules/{category,holiday,department,ticket,ticket/work}/ui.md` (`## Fiori DataTable (2026-12-24)`). Checked all nine slice files in full: `apps/web/src/features/activity-log/components/{index.tsx,table/columns.tsx}`, `apps/web/src/features/category/components/{index.tsx,table/columns.tsx}`, `apps/web/src/features/holiday/components/table/columns.tsx`, `apps/web/src/test/{activity-log/activity-log-page.test.tsx,category/category-page.test.tsx,holiday/holiday-page.test.tsx}`, and `docs/reviews/2026-12-24-fiori-data-table-fe-security.md`. Cross-checked supporting primitives and boundaries (`components/ui/table/{data,data-table-grid,column-pinning}.ts*`, `components/ui/badge.tsx`, `test/components/table/table-container.fixture.ts`, `features/holiday/components/index.tsx`, `features/activity-log/{use.activity-log.ts,activity-log.service.ts,activity-log.queries.ts,components/clean-dialog.tsx}`, `app/(application)/{activity-log,category,holiday}/index.tsx`, `components/layout/sidebar.config.ts`, `apps/api/src/modules/application/{activity-log,category,holiday}/*.route.ts`, and `packages/shared/src/activity-log/activity-log.schema.ts`).
Limitations: Read-only review without shell access; did not re-run Vitest, `typecheck`, `check:conventions`, `verify-greps.ts`, `check:security`, or CDP browser checks (relied on the orchestrator evidence and static verification against `scripts/check-security-quality.ts` and the plan ledger). Did not inspect git history at `4c3717e7` or `66d1af0d` directly to confirm FE-01/FE-02 pre-existence beyond checking that `use.activity-log.ts` and `clean-dialog.tsx` are untouched by the diff and matching the cited lines against the checked-out files at `0b207495`.

## Reviewer reply S3

Verdict: APPROVED
Summary: Slice S3 implements the Fiori DataTable requirements for Tiket Saya, Antrean Saya, and Penugasan Tiket cleanly with no high or medium findings [Certain]. All plan rules (BR1–BR4, BR8, BR9, G2, G6, G7, D3), `ui.md` deltas, F-rules, DS-rules, and L239 description-list semantics are met and backed by targeted UI tests. One low DRY finding is noted for the duplicated requester cell between `queue-rows.tsx` and `worklist-rows.tsx`.

Findings:
- id: S3-F1
  severity: low
  rule: AGENTS.md#coding-guidelines-3
  path: apps/web/src/features/ticket/work/components/worklist/worklist-rows.tsx:101-106
  evidence: The pop-in-aware requester cell (`<span className="wrap-anywhere whitespace-normal">...<span className="block text-xs text-muted-foreground [dl_&]:inline [dl_&]:[font-size:inherit] [dl_&]:before:content-['('] [dl_&]:after:content-[')']">{departmentLabel(row.original)}</span></span>`) and `departmentLabel` (`worklist-rows.tsx:64`) duplicate `apps/web/src/features/ticket/components/queue/queue-rows.tsx:84-86,91-96` verbatim, while `worklist-rows.tsx` already imports shared ticket table cells (`TicketRowLink`, `TicketStatusPill`, `TargetMarkPill`) from `features/ticket/components/`.
  fix: Extract a shared `RequesterCell` (and `departmentLabel`) under `apps/web/src/features/ticket/components/` and reuse it in both `queue-rows.tsx` and `worklist-rows.tsx`.

Coverage:
- Governance & references: `AGENTS.md`, `.agents/skills/frontend-dev-flow/references/rules.md`, `docs/DESIGN.md` (DS-L08, DS-G01–G06, DS-B05, DS-A03, DS-N01–N04), `docs/conventions/testing-policy.md`, `.agents/skills/frontend-code-review/SKILL.md`.
- Plan & module docs: `/tmp/fiori-data-table/review/plan-393e9f02.md` (BR1–BR9, AC1–AC16, G1–G7, Per screen, D1–D3, T6–T16, N1–N8, Ledger), `docs/modules/{category,holiday,department,ticket,ticket/work}/ui.md` (`## Fiori DataTable (2026-12-24)`), `docs/reviews/2026-12-24-fiori-data-table-fe-security.md` (`Status: PASS`).
- Slice diff & full files: `/tmp/fiori-data-table/review/code-track-s3-0b207495.diff`; `apps/web/src/features/ticket/components/index.tsx`; `apps/web/src/features/ticket/components/queue/queue-rows.tsx`; `apps/web/src/features/ticket/components/table/columns.tsx`; `apps/web/src/features/ticket/work/components/worklist/worklist-rows.tsx`; `apps/web/src/test/ticket/gaps/ticket-list-target-gaps.test.tsx`; `apps/web/src/test/ticket/gaps/work-gaps.test.tsx`; `apps/web/src/test/ticket/ticket-list.test.tsx`; `apps/web/src/test/ticket/work/work-lists.test.tsx`; `apps/web/src/test/ticket/work/worklist.test.tsx`.
- Supporting files verified for claims: `apps/web/src/components/ui/table/{data,data-table-grid,column-pin-control}.tsx`, `apps/web/src/features/ticket/{ticket.labels.ts,components/target-mark-pill.tsx}`, `apps/web/src/test/components/table/table-container.fixture.ts`, `apps/web/src/test/ticket/{ticket.fixture.ts,ticket-queue.test.tsx,work/work.fixture.ts}`, `apps/web/{vitest.config.ts,vitest.ui.config.ts}`.

Limitations:
- Read-only review per Rule Zero: did not execute `bun run --cwd apps/web check`, `verify-greps.ts`, Vitest, `typecheck`, or CDP browser inspection; relied on orchestrator evidence at commit `0b207495` (UI 539/539, logic 37/37, `typecheck` 0, `check-parity --strict` 0, CDP long-text widths at 768/1024/1280/1440 px).
- Slices S1 and S2 are reviewed separately; only their interfaces (`DataTable`, `DataTableGrid`, `ColumnPinControl`, `stubTableContainerWidth`) were opened to verify S3 claims.

