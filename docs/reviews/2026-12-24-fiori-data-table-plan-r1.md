# PLAN review r1: fiori-data-table

Reviewed commit: d2dc81b0 · Base: 4c3717e7 · Stage: PLAN
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high` (effort high in the model id), `--mode plan --sandbox`, background

Verdict: REVISE. 1 high, 4 medium, 2 low. F1–F7 accepted. Fixed in the next commit.

## Dispositions

- F1 (high): accepted. `work-lists.test.tsx` renders `TicketList`: it moves to T13 `Files` and Verification; its row index skips `tr[data-pop-in-row]`.
- F2 (medium): accepted. N1 now matches G4 (the saved pin leaves storage on the first load); T9 asserts the stored pins.
- F3 (medium): accepted. T11, T13, T14 name the existing lines that adapt; the new note N8 states the jsdom pop-in default, the wide-container stub, and the L074 run of every test file that renders the changed component.
- F4 (medium): accepted. T15 adds `frontend-testing`, `ticket-queue.test.tsx` (`resize(950)`, `resize(1134)`), and the holiday and department suites.
- F5 (medium): accepted. The ledger uses the seven-column schema of flow §7.
- F6 (low): accepted (same as DESIGN r2 F1). T11 drops `department` from `Files`; its suite stays as regression.
- F7 (low): accepted. T18 `rg` adds `text-\[9px\] font-black uppercase`; the DS-G03 line is `frontend-design/SKILL.md:92`.

Candidate lessons: F1 and F3 repeat L074 (run every test file that renders the changed component) at plan time. The plan now cites L074 in N8; no new lesson.

## Reviewer reply

Verdict: REVISE
Summary: The plan covers BR1–BR9, AC1–AC16, G1–G7, ownership, and dependency ordering cleanly, with no pipes inside table cells and no cross-track skill splits. However, one high and four medium issues remain: T13 breaks `work-lists.test.tsx` (which is misassigned to T14 and omitted from T13's Verification), Design G4 contradicts Note N1 on pin persistence, existing UI tests in T11/T13/T14/T15 break under jsdom default pop-in mode and title-case labels without being accounted for, and `## Ledger` uses a non-standard 6-column schema.

Findings:
- id: F1
  severity: high
  rule: feature-plan Task rule 10 (L184)
  path: /tmp/fiori-data-table/review/plan-d2dc81b0.md:361-362
  evidence: T14 (Antrean Saya) lists `apps/web/src/test/ticket/work/work-lists.test.tsx (when it reads the columns)`, whereas T13 (Tiket Saya) omits it from both `Files` and `Verification` (`bun run --cwd apps/web test:ui src/test/ticket/ticket-list.test.tsx src/test/ticket/gaps`). Opening `apps/web/src/test/ticket/work/work-lists.test.tsx:8-9,39-55` shows it renders `<TicketList />` (Tiket Saya, T13) and `<TicketAssignmentPage />`—never `WorklistRows` (T14). Its line 48 queries `within(screen.getByRole("table")).getAllByRole("row").slice(1)` and asserts `rows[1]` has `"Lewat target"` and `rows[2]` has `"Tepat waktu"`. Because `apps/web/src/components/ui/table/data.tsx:137` activates pop-in mode whenever `popInThreshold !== undefined` and `containerWidth <= 0` (the jsdom default under `stubFormObservers()`), adding `popInThreshold` in T13 inserts a `<tr data-pop-in-row="">` after each data row, turning `rows[1]` into ticket 1's pop-in row and breaking `work-lists.test.tsx` during T13 without T13's Verification running it.
  fix: Move `apps/web/src/test/ticket/work/work-lists.test.tsx` from T14 `Files` to T13 `Files`, add `src/test/ticket/work/work-lists.test.tsx` to T13's `test:ui` Verification command, and state that `work-lists.test.tsx:48-53` adapts by excluding `tr[data-pop-in-row]` (or stubbing a wide container width).

- id: F2
  severity: medium
  rule: BR9, G4
  path: /tmp/fiori-data-table/review/plan-d2dc81b0.md:246,357,374-376
  evidence: `## Design` → `G4` (line 246) states: `"The persistence effect (data.tsx:312-319) then writes the normalized pins, so a saved pin on a pop-in column leaves storage on the first load"`. `## Tasks` → `Notes` → `N1` (lines 374–376), cited by T9 (`BR9, G4 (N1)`), states the opposite: `"The stored pin stays (no write on read)."` In `apps/web/src/components/ui/table/data.tsx:310-319`, the `useEffect` already persists `normalizedPinning` for every column in `rendered = new Set(leafIds)` on mount, so dropping a pop-in column id in `normalizePinning` will overwrite `localStorage` unless `data.tsx:312-319` is intentionally changed. A worker executing T9 cannot satisfy both `G4` and `N1`, and T9's Verification (line 357) asserts neither storage outcome.
  fix: Reconcile `N1` with `G4` (either update `N1` to match `G4` so the saved pin leaves storage via `data.tsx:312-319`, or update `G4` if storage must stay untouched) and add an explicit `localStorage` assertion to T9's `data-table-pop-in.test.tsx` Verification.

- id: F3
  severity: medium
  rule: feature-plan Task rule 10 (L184), L055
  path: /tmp/fiori-data-table/review/plan-d2dc81b0.md:359,361,362
  evidence: Several existing UI assertions in the cited test files break when `popInThreshold` (jsdom default `containerWidth === 0` → pop-in active, `data.tsx:137`) and title-case `meta.label` land, but T11, T13, and T14 Verifications do not account for them: (1) T11 — `apps/web/src/test/category/category-page.test.tsx:67-70` indexes `screen.getAllByRole("row").slice(1)` expecting `names[1]` to contain `"Printer"` and `names[2]` `"Akun"`, which shifts when `"Urutan: 1"` pop-in rows appear; (2) T11 — `apps/web/src/test/holiday/holiday-page.test.tsx:154` asserts `expect(names).toContain("Atur pin NAMA")`, which fails when `HolidayColumns` changes `meta.label` to title case `"Nama"` (`plan-d2dc81b0.md:258`); (3) T13 — `apps/web/src/test/ticket/ticket-list.test.tsx:56` uses exact `screen.getByText("Belum ditetapkan")` (and `ticket-list-target-gaps.test.tsx:41` uses exact `screen.findAllByText("Tinggi")`), which fails in pop-in mode (`data-table-grid.tsx:128-132`) when the bare string sits inside `<dd>` as `": Belum ditetapkan · "` unless wrapped in an inline `<span>` or rendered wide; T13 omits `ticket-list.test.tsx:56`; (4) T14 — `apps/web/src/test/ticket/work/worklist.test.tsx:54-55,62-66,75-79,93-96,115-116` asserts full-width header arrays (`["Tiket", "Pemohon", "Status", "Prioritas", "Target", "Aksi"]`, and with `"Diperbarui"`) and indexes directly into `within(desktop()).getAllByRole("row").slice(1)` across five existing tests, all of which fail under `stubFormObservers()` once `WorklistRows` sets `popInThreshold`.
  fix: Update T11, T13, and T14 Verifications to name these existing test lines (`category-page.test.tsx:67-70`, `holiday-page.test.tsx:154`, `ticket-list.test.tsx:56`, `worklist.test.tsx:54-116`) and specify how they adapt (wide container stub via `ResizeObserver` for full-column assertions, excluding `[data-pop-in-row]` when indexing data rows, updating `"Atur pin Nama"`, and keeping inline value spans or wide stubs for exact text checks).

- id: F4
  severity: medium
  rule: feature-plan Task rules (Files, REQUIRED SKILL, Verification, L184)
  path: /tmp/fiori-data-table/review/plan-d2dc81b0.md:363
  evidence: T15 lists `features/ticket/components/queue/queue-rows.tsx` and `"wrap classes in the T11–T14 column files when the measure needs them"`, yet lists no test files in `Files`, sets `REQUIRED SKILL` to `frontend-ui` only (omitting `frontend-testing`), and runs `bun run --cwd apps/web test:ui src/test/category src/test/activity-log src/test/ticket` (omitting `src/test/holiday` and `src/test/department`). In `apps/web/src/test/ticket/ticket-queue.test.tsx`, lines 421, 444, and 460 hardcode `resize(950)` expecting full headers on `unassigned` (current threshold `835`), and lines 434, 461, and 462 hardcode `resize(1134)` expecting full headers on `assigned` (current threshold `1100`, only 34 px above 1134 at 10/11 px text). Raising `ASSIGNED_POP_IN_THRESHOLD` above `1134` or a T11–T14 threshold above a test's wide-width stub will require updating test files, and modifying wrap classes in `holiday`/`department` (both tested with long text in N3/AC6) is not covered by T15's Verification command.
  fix: Add `frontend-testing` to T15 `REQUIRED SKILL`, list `apps/web/src/test/ticket/ticket-queue.test.tsx` (and any T11–T14 test file whose wide-width stub is crossed by a measured threshold) in T15 `Files`, and add `src/test/holiday src/test/department` to T15's `test:ui` Verification command.

- id: F5
  severity: medium
  rule: docs/ai-development-flow.md §7
  path: /tmp/fiori-data-table/review/plan-d2dc81b0.md:433-439
  evidence: `## Ledger` uses a custom 6-column table `| # | When | Who | What | Commit | Result |` with placeholder commits (`plan commit`, `(this commit)`) and no link to the DESIGN r1 review file in row 3. `docs/ai-development-flow.md` §7 (lines 487–495) and `.agents/skills/feature-plan/templates/plan.md:105-111` require the 7-column schema `| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |`, with standardized `Stage` values (`self-review <code>`, `review-<STAGE>`, `task`, `launch`, `security`, `qa`, `verify`, `cleanup`), round number in `Task`, verdict/SHA/open count in `Exit`, and the review file link in `Evidence`.
  fix: Replace the `## Ledger` table with the 7-column SOP schema (`| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |`), move `self-review SA`, `self-review ARC`, and `review-DESIGN` into `Stage`, record the verdict/SHA/open counts in `Exit`, and link the DESIGN r1 review file in `Evidence`.

- id: F6
  severity: low
  rule: feature-plan Task rules (Files)
  path: /tmp/fiori-data-table/review/plan-d2dc81b0.md:259,359
  evidence: Both `## Design` → Per screen (`plan-d2dc81b0.md:259`) and `docs/modules/department/ui.md` (`/tmp/fiori-data-table/review/plan-r1-modules.diff:45`) explicitly state `"the name inherits the 12 px cell size (no column file change)"`, and `apps/web/src/features/department/components/table/columns.tsx` already wraps text and uses title-case headers. However, T11 `Files` (line 359) still lists `apps/web/src/features/{category,holiday,department}/components/table/columns.tsx` and `apps/web/src/test/department/department-columns-gaps.test.tsx` without any edit or new assertion for Departemen in T11's Verification.
  fix: Narrow T11 `Files` to `apps/web/src/features/{category,holiday}/components/table/columns.tsx` (removing `department` from edited files while keeping `src/test/department` in T11's regression `test:ui` Verification).

- id: F7
  severity: low
  rule: feature-plan Task rules (Verification)
  path: /tmp/fiori-data-table/review/plan-d2dc81b0.md:366
  evidence: T18's Verification runs `rg -n -e "text-\[9px\] uppercase" -e "text-\[9px\] text-muted" docs/DESIGN.md .agents/skills/frontend-ui`. In `.agents/skills/frontend-ui/references/data-table.md:146`, the table header example is `header: () => <span className="text-[9px] font-black uppercase">Aksi</span>,`, which does not match `"text-\[9px\] uppercase"` because `font-black` sits between the two tokens. In addition, T18 `Files` (and `## Design` line 286) cites `.agents/skills/frontend-design/SKILL.md:91` (the wrapped continuation `"  hidden."`); the actual DS-G03 alignment line (`"- Text and status align left. Numbers and amounts align right (DS-T02)."`) is line 92.
  fix: Add `-e "text-\[9px\] font-black uppercase"` to T18's `rg` Verification pattern, and update the citation from `.agents/skills/frontend-design/SKILL.md:91` to `:92`.

Coverage: Read `/tmp/fiori-data-table/review/plan-d2dc81b0.md` in full, `/tmp/fiori-data-table/review/plan-r1-modules.diff` in full, `.agents/skills/feature-plan/SKILL.md` and `templates/plan.md`, `docs/ai-development-flow.md` (§1–§9, including §5 and §6), `docs/team.md`, `docs/qa/README.md`, `docs/DESIGN.md` (front matter, Typography, Data table, DS-G03, Fiori Visual Alignment, Known Deviations), `docs/design.rules.json`, `docs/prd/README.md`, `apps/web/package.json`, `apps/web/vitest.logic.config.ts`, `apps/web/vitest.ui.config.ts`, all 7 table test files (`data-table-grid.test.tsx`, `data-table-pop-in.test.tsx`, `column-settings.test.tsx`, `column-pinning.test.ts`, `column-order.test.ts`, `use-column-pinning.test.ts`, `data-table-full-width-row.test.tsx`, `data-table-pagination.test.tsx`), the feature test files (`category-page.test.tsx`, `holiday-page.test.tsx`, `department-columns-gaps.test.tsx`, `department-list.test.tsx`, `activity-log-page.test.tsx`, `ticket-list.test.tsx`, `ticket-list-target-gaps.test.tsx`, `ticket-queue.test.tsx`, `worklist.test.tsx`, `work-lists.test.tsx`, `ticket.fixture.ts`), the table and feature source files (`data.tsx`, `data-table-grid.tsx`, `column-pin-control.tsx`, `column-settings.tsx`, `column-pinning.ts`, `use-column-pinning.ts`, `data-table-pagination.tsx`, `sortable.tsx`, `tooltip.tsx`, `use-tooltip-focus-return.ts`, and all 7 caller column/page files), and the cited skill reference lines in `frontend-ui` and `frontend-design`.
Limitations: Per RULE 0, no shell commands, directory listings, repo-wide greps, or test runs were executed; unlisted test files outside the paths named in the plan or common sibling names (such as other tests under `src/test/ticket/gaps/` or `src/test/activity-log/`) could not be enumerated.
