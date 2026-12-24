# Fiori Penugasan Tiket — plan

Branch: `feature/fiori-ticket-assignment` (from `origin/dev` b09f11d8). Tier: Full (user answer
2026-12-24: shared table primitives and `FilterSelect` change for several lists). Module:
[`ticket/assignment`](../modules/ticket/assignment/README.md). Design input:
[ADR 0028](../architecture/0028-responsive-fiori-merge.md), `docs/DESIGN.md` (DS-L08), the FE
foundation of PR #219 ([plan](2026-12-24-fe-fiori-foundation.md),
[QA](../qa/2026-12-24-fe-fiori-foundation.md)), and this `## Discovery` section.

## Discovery

### Problem and impact

- **Problem.** The queue `/ticket/assignment` "Penugasan Tiket" does not meet DS-L08 and the
  Fiori benchmark. From `lg` the table is wider than its container, so it scrolls sideways. The
  pinned "Aksi" column then covers "Target", and hidden pin buttons take the focus (QA
  observation O2, WCAG 2.4.11). Below `lg` the filter dialog applies each choice at once, and
  several touch targets are below 44px (QA observation O3).
- **Who has it.** The IT Admin, who reads each new ticket and names its PIC many times a day
  (`docs/modules/ticket/assignment/ui.md` → Queue). Keyboard users have the focus problem.
- **Outcome.** The queue follows DS-L08 at 390, 768, 1024, and 1280 px, with no inspector FAIL
  and no `touch-target` WARN on its own controls.
- **Success signal.** The `sap-fiori` inspector at 390, 768, and 1280 px shows 0 FAIL on both
  tabs. The table has `scrollWidth` equal to `clientWidth` at 1024 and 1280 px in both tabs.
- **Non-goals.** A count on the view tabs (audit C-12; rejected, summary BR1 stays). A second
  column or a description excerpt (audit C-11: needs a contract field or a large layout). Other
  dialogs and the ticket detail, except the initial focus of the assign dialog (C-07). Infinite
  loading. Any backend, `@ticketing/shared`, or permission change. The DS-L08 layout of
  "Antrean Saya" beyond the shared filter-select label (see ASSUMPTION A1).
- **Affected.** `apps/web/src/features/ticket/components/queue/**`,
  `features/ticket/components/filter-select.tsx` and its caller
  `features/ticket/work/components/worklist/worklist-filters.tsx` ("Antrean Saya"),
  `features/ticket/components/assignment/assignment-dialog.tsx`,
  `components/ui/table/{data,data-table-grid,data-table-pagination}.tsx` (every `DataTable`),
  `components/ui/table/use-column-pinning.ts`, `docs/DESIGN.md` and `docs/design.rules.json`
  (DS-G03 dates), the DS-G03 mirrors in `frontend-design/SKILL.md:92` and
  `frontend-ui/references/data-table.md:157` (DESIGN Change Process item 4; see N9),
  `docs/modules/ticket/assignment/ui.md`.

### Codebase findings

Exists:
- Route `apps/web/src/app/(application)/ticket/assignment.tsx`: guard `ticketReadAll`, search
  `QueryTicketAssignmentSchema`, loader `ticketQueries.assignments`.
- Page `features/ticket/components/queue/index.tsx:71-124`: title block, `Tabs` with
  `max-lg:min-h-11` triggers, `QueueFilters`, toolbar "Tiket (n)" plus "Muat Ulang"
  (`size="sm"`, 32px at every width, `:90`), skeleton, error, and the empty texts of DS-G06.
- Filters `queue-filters.tsx:84-131`: filter row from `lg` (`lg:bg-muted/50`); below `lg` a
  `Dialog` with `fullScreenBelowSm`. Each `FilterSelect` calls `update` at once, so a choice
  writes the URL at once (`:70`, `:75-81`); "Hapus filter staf IT" does too (`:64`). "Lihat n tiket" only closes (`:116-118`). Badges of the
  active filters below `lg` (`:122-130`).
- `features/ticket/components/filter-select.tsx:15-16`: the trigger shows only the value; the
  field name is in `aria-label` and in the "all" item. Callers: `queue-filters.tsx`,
  `work/components/worklist/worklist-filters.tsx`.
- Rows `queue-rows.tsx:86-127`: `DataTable` from `lg` with `defaultPinning` end `actions`,
  `persistState={false}`, `enableReorder={false}`. Below `lg` a card list (`:129-164`) whose only
  link is `TicketRowLink` (number and title, `table/columns.tsx:10-17`); row actions
  `max-lg:h-11` and `max-lg:size-11` (`:44`, `:55`). Dates align left (`:96`, `:101-105`).
- `components/ui/table/data-table-grid.tsx:274`: every pinnable header renders
  `ColumnPinControl` (20px icon button with a `title`, `column-pin-control.tsx:26-30`). No prop
  turns it off. Pinned cells are `sticky` with `inset-e` offsets (`:34-36`).
- `components/ui/table/data.tsx:397`: the scroll container has no `scroll-padding`, so the
  browser can scroll a focused cell under a pinned column.
- `components/ui/table/data-table-pagination.tsx:65-126`: page-size select `size="sm"` and four
  icon buttons without a `Tooltip`. Used by every `DataTable` (7 callers) and directly by three
  card lists (`ticket/components/index.tsx`, `queue-rows.tsx`, `worklist-rows.tsx`).
- `components/ui/form/select.tsx:110`: `SelectForm` sets `disabled={isLoading || disabled}` on its
  trigger. Callers: `assignment-dialog.tsx`, `ticket-fields.tsx`, `bulk-others-dialog.tsx`.
- `assignment-dialog.tsx:301-306`: the PIC `SelectForm` is disabled while the staff list loads
  (`isLoading`, `!staffOptions.length`), so the first focus goes to the next enabled field.
- Counter `assignment_queue` exists (`packages/shared/src/ticket/summary/summary.schema.ts:23`),
  but summary BR1 forbids a count on a list tab (`docs/modules/ticket/summary/README.md:125`).

Observed (inspector and CDP measurement, 2026-12-24, scratch DB `ticketing_uiaudit`, admin):
- `?view=assigned`: 1 FAIL `focus-obscured` at 1280 px ("Atur pin Target", "Atur pin
  Diperbarui"); `touch-target` WARN at 390 and 768 px (7 targets: search input, "Muat Ulang",
  page-size select, four pager buttons); `icon-tooltip` WARN on the four pager buttons.
- Table width (`scrollWidth` / `clientWidth`): assigned 1142 / 718 at 1024 px, 1142 / 974 at
  1280 px, 1142 / 1134 at 1440 px. Unassigned 835 / 718 at 1024 px. The "Aksi" column is 208px
  (assigned) and 180px (unassigned); "Status" is 161px because "Menunggu Pemohon" does not wrap.
- Evidence: `/tmp/fiori-assign/base/` (reports and screenshots, scratch).

Practice:
- Practice: a Fiori responsive table moves low-priority columns into a pop-in area when the
  table is narrow, keeps 2–3 key columns, and shows each label above its value. Source:
  `sap-fiori` skill `references/components.md:184`, `references/css-kit.md:152`.
- Practice: on tablet the filter bar is collapsed; on a phone it sits behind a filter dialog,
  and columns move to pop-ins. Source: `sap-fiori` `references/floorplans-and-layouts.md:142`;
  DS-L08 makes it a `Sheet` with "Terapkan".
- Practice: filter-bar fields have visible labels. Source: `sap-fiori`
  `references/stack-mapping.md:169`.
- Practice: responsive tables right-align dates and times. Source: `sap-fiori`
  `references/patterns-and-states.md:254` (Responsive Table content formatting cheat sheet).
- Practice: a focused element must not be entirely hidden by author content (WCAG 2.2 SC
  2.4.11, AA). `scroll-padding` on the scroll container is the CSS technique for sticky parts
  (W3C Understanding 2.4.11, technique C43).
- Practice: an object-cell card is one named link to the detail, and secondary actions are
  siblings (`frontend-design` `references/responsive.md` → List report and worklist).

### Weak points

1. **Shared primitives.** The pin, focus, and pager fixes change every `DataTable`. Evidence:
   7 callers. Mitigation: the pin hiding is opt-in; the focus fix and the 44px pager only add
   behavior. Tier Full (user answer).
2. **`FilterSelect` is shared with "Antrean Saya".** Its desktop label changes too. Applying all
   of DS-L08 to that screen is a separate branch (ASSUMPTION A1).
3. **A new DS-G03 date rule** makes every other table with left-aligned dates a Known
   Deviation until a change touches it (ASSUMPTION A2).
4. **1024 px is tight.** 718px must hold the assigned view: today 9 columns need 1142px. The
   design must merge or pop in columns and shorten the action column. No weak point in the
   requirement itself; the risk is in the layout, which `feature-design` decides.
5. **Tab count rejected.** It conflicts with summary BR1 (user Q7 of S7). The user kept BR1.

### Business rules

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | From `lg` (1024px), the queue table fits its container in both tabs: no sideways scroll. Low-priority values move into the row (pop-in), not out of the screen | user answer 2026-12-24; DS-L08; Fiori responsive table | `queue-rows.tsx` | planned |
| BR2 | A control that gets keyboard focus inside a `DataTable` is never entirely hidden under a pinned column | WCAG 2.4.11; QA O2 | `components/ui/table/` | planned |
| BR3 | A `DataTable` can hide its column pin controls; the queue hides them and keeps "Aksi" pinned to the right | user answer 2026-12-24; audit C-17 | `components/ui/table/`, `queue-rows.tsx` | planned |
| BR4 | Below `lg`, every queue filter except search sits in a `Sheet`. Choices stay pending until "Terapkan" writes them to the URL. "Atur Ulang" clears the pending choices. Closing without "Terapkan" leaves the list unchanged | DS-L08, DS-G01; user answer 2026-12-24 | `queue-filters.tsx` | planned |
| BR5 | Below `lg`, every touch target of the queue is 44px or more: search, "Filter", tabs, "Muat Ulang", row actions, card link, page-size select, and pager buttons | DS-L08; QA O3 | queue, `data-table-pagination.tsx` | planned |
| BR6 | Each icon-only pager button has an accessible name and a `Tooltip` | DS-B05, DS-A03 | `data-table-pagination.tsx` | planned |
| BR7 | Below `lg`, each queue card is one named link to the ticket detail; row actions are sibling controls, not inside the link | `frontend-design` responsive.md; DS-L08 | `queue-rows.tsx` | planned |
| BR8 | From `lg`, a filter select shows its field name with the chosen value, for example "Status: Baru" | user answer 2026-12-24; audit C-13; Fiori filter bar | `filter-select.tsx` | planned |
| BR9 | Date and time columns align right with tabular figures; the header aligns like its cells | user answer 2026-12-24; audit C-16; Fiori cheat sheet | `queue-rows.tsx`, DS-G03 in `docs/DESIGN.md` | planned |
| BR10 | When the assign dialog opens, the first focus never lands on another field: it is in the PIC field, or, while the staff list loads, on the dialog itself and then in the PIC field when the list arrives, unless the user has moved the focus | `ticket/assignment/ui.md` → Assign dialog; audit C-07; user answer 2026-12-24 | `assignment-dialog.tsx` | planned |
| BR11 | The list stays paged with 20 rows per page in both tabs; the data, order, and URL state do not change | user answer 2026-12-24 (ui.md → List loading mode, 2026-12-16) | queue | planned |

### Acceptance criteria

| ID | BR | Example (Given / When / Then) | Screen | Proof |
|---|---|---|---|---|
| AC1 | BR1 | Given "Sudah Ditugaskan" with 6 rows at 1024 px, when the table shows, then its `scrollWidth` equals its `clientWidth`, and staff, priority, target, and update time are visible for each row | queue | QA black box (CDP measure) |
| AC2 | BR1 | Given "Belum Ditugaskan" at 1024 and 1280 px, when the table shows, then no sideways scroll | queue | QA black box |
| AC3 | BR1 | Negative: given a title of 100 characters and a department name of 60 characters at 1024 px, when the row shows, then the text wraps and the table still does not scroll sideways | queue | QA black box |
| AC4 | BR2 | Given a `DataTable` with a pinned end column that scrolls sideways, when Tab reaches a cell control under the pinned column, then the control scrolls into the visible part | any table | UI test (the scroll container gets the scroll padding) + browser inspector (no `focus-obscured` FAIL) |
| AC5 | BR3 | Given the queue at 1280 px, when the headers show, then no "Atur pin …" button exists, and "Aksi" stays at the right edge | queue | UI test |
| AC6 | BR3 | Negative: given a table that does not opt out (Kategori), when it shows, then its pin controls stay | `/category` | UI test |
| AC7 | BR4 | Given 390 px, when the user opens "Filter", picks "Ditolak", and closes the `Sheet` without "Terapkan", then the URL and the list do not change | queue | UI test |
| AC8 | BR4 | Given 390 px, when the user picks "Ditolak" and taps "Terapkan", then the URL holds `status=rejected`, `page` is 1, the `Sheet` closes, and the badge "Ditolak" shows | queue | UI test |
| AC9 | BR4 | Given an applied filter, when the user opens the `Sheet` and taps "Atur Ulang", then the pending choices return to the defaults; the URL changes only after "Terapkan" | queue | UI test |
| AC10 | BR5 | Given 390 and 768 px, when the inspector runs, then no `touch-target` WARN names a queue control or a pager control | queue | QA black box (inspector) |
| AC11 | BR6 | Given the pager, when a pager button gets focus, then a `Tooltip` with its name shows | any paged list | UI test + inspector (no `icon-tooltip` WARN) |
| AC12 | BR7 | Given 390 px, when a screen reader lists the links of a card, then one link names the ticket number and title, and "Tugaskan" is a separate button | queue | UI test |
| AC13 | BR8 | Given 1280 px and status "Baru", when the filter row shows, then the trigger reads "Status: Baru"; with no choice it reads the "all" label | queue, Antrean Saya | UI test |
| AC14 | BR9 | Given 1280 px, when the table shows, then the "Dibuat" column (Belum Ditugaskan) and the "Target" column (Sudah Ditugaskan) align right, header included, with `tabular-nums`; given a container wide enough for every column (1440 px with the sidebar collapsed), "Diperbarui" aligns the same way; a date in the pop-in line uses `tabular-nums` | queue | UI test + visual |
| AC15 | BR10 | Given a slow staff list, when "Tugaskan" opens the dialog, then the focus is not on the radio "Tinggi"; when the list arrives, the focus moves to the PIC field. Negative: if the user tabbed to another field before the list arrived, the focus stays there | assign dialog | UI test |
| AC16 | BR11 | Given page 2 of "Sudah Ditugaskan", when the layout changes from 1280 to 390 px, then the URL keeps `view`, filters, `page`, and `take`, and the same rows show as cards | queue | QA black box |

### Abuse cases

N/A: no money, stock, posted document, permission, export, upload, or import. The change is
presentation only. Permission gating (`requirePermission`, `allowed_actions`) stays as it is.

### Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | QA O2, O3; inspector baseline; user brief |
| C2 | Actors, permissions, scope | Clear | IT Admin, `ticketing:ticket:read-all` (ui.md → Screens); no change |
| C3 | Scope and non-goals | Clear | user answers 2026-12-24 (Q1–Q8) |
| C4 | Rules and examples | Clear | BR1–BR11, AC1–AC16 |
| C5 | Data, lifecycle, delete | N/A | no data change |
| C6 | States and transitions | N/A | no status change |
| C7 | UX flow and list mode | Clear | paged 20 kept (Q5); flow unchanged; ui.md delta in `feature-design` |
| C8 | Edge, failure, abuse | Clear | AC3 (long text), AC7 (no apply), AC15 (slow staff list); abuse N/A |
| C9 | Integrations, background work | N/A | none |
| C10 | Non-functional, privacy | Clear | WCAG 2.4.11, DS-L08 44px and 16px; no personal data change |
| C11 | Impact on modules and contract | Clear | Codebase findings; no contract change |
| C12 | Terminology | Clear | "Penugasan Tiket", "PIC", "Pendamping", "Staf IT" from ui.md |
| C13 | Completion signal | Clear | AC1–AC16; inspector 0 FAIL at 390, 768, 1280 px |

### Clarifications

### Session 2026-12-24

- Q1 (table width) → From 1024 px: the table fits from `lg` with pop-in of low-priority values.
- Q2 (filters below `lg`) → `Sheet` with "Terapkan" (DS-L08), built locally in the queue; it moves
  to `components/ui/` on its second use (DS-N04).
- Q3 (benchmark polish) → Visible filter labels (C-13), right-aligned dates (C-16), hidden pin
  controls (C-17). Tab count (C-12) chosen first, then withdrawn in Q7.
- Q4 (GitHub tracking) → No. Only the draft PR into `dev`.
- Q5 (list loading mode) → Paged, 20 rows, both tabs (unchanged).
- Q6 (tier) → Full.
- Q7 (tab count vs summary BR1) → Withdraw C-12. Summary BR1 stays.
- Q8 (dialogs) → C-07 only. C-11 stays out.
- Design Q9 (table pattern) → Fiori pop-in: core columns stay, low-priority values move into a pop-in line when the container is narrow.
- Design Q10 (row action) → Keep the direct button "Ubah Penugasan" (decision of 2026-12-21).
- Design Q11 (Sheet side) → Bottom `Sheet`, at most 90dvh, header and footer always visible.
- ASSUMPTION A1 → The `FilterSelect` label change reaches "Antrean Saya". This branch changes
  nothing else on that screen; its DS-L08 layout stays a Known Deviation for its own branch.
- ASSUMPTION A2 → The new DS-G03 date rule applies to tables that a change touches. Other
  tables with left-aligned dates become a Known Deviation row in `docs/DESIGN.md`.

### Ready

Ready: 2026-12-24, Mikael Aditya N (SA). Next: SA (`ui.md` requirements in `feature-design`).

## Change brief

The queue `/ticket/assignment` moves to DS-L08 and the Fiori benchmark. Input: `## Discovery`
(BR1–BR11, AC1–AC16) and the design in
[`ui.md` → Fiori benchmark (2026-12-24)](../modules/ticket/assignment/ui.md#fiori-benchmark-2026-12-24).
From `lg` the table fits through a Fiori pop-in line; below `lg` the filters move into a bottom
`Sheet` with "Terapkan", and every target is 44px. Shared changes: `DataTable` (pin-control
opt-out, focus clear of pinned columns, pop-in line) and `DataTablePagination` (44px, `Tooltip`).
`FilterSelect` shows "Label: value". The assign dialog focuses PIC first. One `fe` track; no
backend, no `@ticketing/shared`, no permission key, so no contract lock (flow §6.2 step 1: no
schema change). Non-goals: see `## Discovery` → Problem and impact.

## Per position

Hand-off order: SA → ARC → FE → ARC (records) → QA. `BE` is `n/a`: the change has no backend.

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Mikael Aditya N | T1–T3 | Ready stop passed (2026-12-24); `ui.md` requirements written | ARC (Mikael Aditya N) |
| ARC | Mikael Aditya N | T4–T5, T16–T17 | Start bundle approved, `self-review ARC` row, approved plan commit as hand-off SHA. Records: DESIGN.md, `ui.md` status, PRD row | FE (Mikael Aditya N); after T17: QA (Mikael Aditya N) |
| FE | Mikael Aditya N | T6–T15 | `fe` tasks in the ledger, affected tests and web type check green, security evidence file, track merged into `feature/fiori-ticket-assignment` | ARC (Mikael Aditya N) for records |
| QA | Mikael Aditya N | T18–T21 | CODE branch review `APPROVED`, QA report PASS, no open high or medium finding, sign-off | User (end stop) |

The full gate (`frontend-verify`) runs once on the final commit in `branch-finish` §2, in the QA
holder's session (flow §1 principle 8). It is not a task.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | this plan → `## Discovery` | `feature-discovery` | – | Ready stop recorded 2026-12-24 | – |
| T2 | docs | SA | self-review | `docs/modules/ticket/assignment/ui.md` → Fiori benchmark | `feature-design` | – | Ledger row `self-review SA`: every BR has an AC; rejecting rules have a negative AC (AC3, AC6, AC7); every `Elements` row names its data and AC | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Design commit; next ARC (Mikael Aditya N). SA stops | T2 |
| T4 | docs | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle: `feature-plan` checklist; every BR and AC maps to a task Verification | T3 |
| T5 | docs | ARC | hand-off | – | none (hand-off) | – | Approved plan commit = hand-off SHA = fork SHA; next FE (Mikael Aditya N). ARC stops until T15 | T4 |
| T6 | fe | FE | ui | `apps/web/src/components/ui/table/{data,data-table-grid,use-column-pinning}.tsx` (or `.ts`), `apps/web/src/test/components/table/data-table-grid.test.tsx`, `apps/web/src/test/components/table/use-column-pinning.test.ts` | `frontend-ui`, `frontend-testing` | DS-A03, WCAG 2.4.11, BR2, BR3 (N1, N2) | `data-table-grid.test.tsx`: with the opt-out prop no "Atur pin …" button renders and the pinned column keeps `data-pin-side="end"` (AC5, fails first); without it the controls stay (AC6). `use-column-pinning.test.ts` or a new case: with mocked widths the scroll container gets `scroll-padding-inline-start` (start pins plus the sticky first column), `-end` (end pins), and `scroll-padding-top` (header), each at most half of the container (AC4, fails first). Browser proof of AC4 is the orchestrator's check after T6 (N2). Worker checkpoint after T6 (N10). `bun run --cwd apps/web test:ui src/test/components/table`; `bun run --cwd apps/web test:logic src/test/components/table`; `bun run --cwd apps/web typecheck` | T5 |
| T7 | fe | FE | ui | `apps/web/src/components/ui/table/{data,data-table-grid}.tsx`, new `apps/web/src/test/components/table/data-table-pop-in.test.tsx` (the `ColumnMeta` declaration lives in `data-table-grid.tsx:11-19`) | `frontend-ui`, `frontend-testing` | DS-G02, DS-G03, DS-L05, BR1, BR9 (N3, N5) | New `data-table-pop-in.test.tsx`: below the threshold the pop-in columns leave the header and one pop-in row per data row shows a description list of label and value in column order; above it every column shows and no pop-in row exists; before the first measure the table is in pop-in mode; a row without a value omits that pair; a column with end alignment puts `justify-end` on its header content and `text-right` on its cells (fail first). `bun run --cwd apps/web test:ui src/test/components/table`; `bun run --cwd apps/web typecheck` | T6 |
| T8 | fe | FE | ui | `apps/web/src/components/ui/table/data-table-pagination.tsx`, `apps/web/src/test/components/table/data-table-pagination.test.tsx` | `frontend-ui`, `frontend-testing` | DS-B05, DS-A03, DS-L08, BR5, BR6 | `data-table-pagination.test.tsx`: focusing "Halaman berikutnya" shows a `Tooltip` with that name (AC11, fails first); the four buttons and the page-size trigger carry the `max-lg` 44px classes, and the button group uses `max-lg:gap-2`. `bun run --cwd apps/web test:ui src/test/components/table`; `bun run --cwd apps/web typecheck` | T7 |
| T9 | fe | FE | ui | `apps/web/src/features/ticket/components/filter-select.tsx`, `apps/web/src/features/ticket/components/queue/queue-filters.tsx` (desktop props only), `apps/web/src/features/ticket/work/components/worklist/worklist-filters.tsx`, `apps/web/src/test/ticket/ticket-queue.test.tsx`, `apps/web/src/test/ticket/work/worklist.test.tsx` | `frontend-ui`, `frontend-testing` | DS-O01, BR8 (N4) | `ticket-queue.test.tsx`: the desktop status trigger reads "Status: Baru" and its accessible name is the field name "Status"; with no choice the type trigger reads "Semua jenis permintaan"; the compact dialog trigger shows the value only (AC13, fails first). The combobox queries by "Semua …" name in `ticket-queue.test.tsx` (`:155-227`) move to the field names. `worklist.test.tsx:125-136` moves to the field names and asserts "Prioritas: …" on "Antrean Saya". `queue-filters.tsx` renders the desktop and the compact `FilterSelect` with separate props (the prefix only on desktop). `bun run --cwd apps/web test:ui src/test/ticket`; `bun run --cwd apps/web typecheck` | T8 |
| T10 | fe | FE | ui | `apps/web/src/features/ticket/components/queue/{index,queue-rows}.tsx`, `apps/web/src/features/ticket/components/table/columns.tsx` (only when the card link needs a prop), `apps/web/src/test/ticket/ticket-queue.test.tsx` | `frontend-ui`, `frontend-design`, `frontend-testing` | DS-G02, DS-G03 (new date line, N5), DS-G04, DS-L08, BR1, BR3, BR5, BR7, BR9, BR11 (N3) | `ticket-queue.test.tsx`: no "Atur pin" button in the queue (AC5); date cells and headers carry the end alignment and `tabular-nums` (AC14); a card has one link named by number and title, "Tugaskan" is not inside it, and the action group sits in a `relative z-10` block with `max-lg:gap-2` (AC12); "Muat Ulang" has the `max-lg` 44px class; AC14 checks "Dibuat" and "Target" headers (`justify-end`) and cells (`text-right`, `tabular-nums`), a pop-in date (`tabular-nums`), and "Diperbarui" with a stubbed wide container. The existing cases `:273-295` (AC106, cell index) and `:304-325` (header order) adapt: they stub a container width through `ResizeObserver` and check both the pop-in and the full-width column orders (`stubFormObservers` in `ticket.fixture.ts:10-13` makes jsdom start in pop-in mode); pop-in columns are `requester`, `type` (unassigned) and `requester`, `type`, `priority`, `updated` (assigned) (fail first). `bun run --cwd apps/web test:ui src/test/ticket`; `bun run --cwd apps/web typecheck`; visual: orchestrator CDP measure at 1024, 1280, 1440 (AC1–AC3) | T9 |
| T11 | fe | FE | ui | `apps/web/src/features/ticket/components/queue/queue-filters.tsx`, `apps/web/src/components/ui/input-group.tsx` (only when the input cannot fill the group from the caller), `apps/web/src/test/ticket/ticket-queue.test.tsx` | `frontend-ui`, `frontend-forms`, `frontend-testing` | DS-L08, DS-G01, DS-W04, BR4, BR5 (N6) | `ticket-queue.test.tsx` replaces "applies a compact filter immediately…" (`:148`) with: choose "Ditolak" and close without "Terapkan" → URL unchanged (AC7); choose and "Terapkan" → `status=rejected`, `page=1`, badge "Ditolak" (AC8); "Atur Ulang" resets pending only (AC9); "Hapus filter staf IT" in the `Sheet` clears only the pending staff; the `Sheet` opens with the applied values; the `Sheet` controls carry the 44px class (fail first). `:164` adapts to the `Sheet`; `:187` keeps its badge check. The search group and its input carry the 44px class; a `matchMedia` change to `lg` closes the `Sheet` and focuses the search field (N6). `bun run --cwd apps/web test:ui src/test/ticket`; `bun run --cwd apps/web typecheck` | T10 |
| T12 | fe | FE | form | `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx`, `apps/web/src/test/ticket/assignment-dialog.test.tsx` | `frontend-forms`, `frontend-testing` | DS-O03, WCAG 2.4.3, BR10 (N7) | `assignment-dialog.test.tsx`: with a pending staff query, the focus after open is on the dialog content, not on "Tinggi"; when the query resolves, the focus moves to the PIC trigger (AC15, fails first). Negative: a user who moved the focus to "Sedang" before the query resolves keeps it there (AC15). Without PIC (`change_priority` without transfer) the Radix default stays. After a staff error PIC is disabled with "Staf IT tidak dapat dimuat." `bun run --cwd apps/web test:ui src/test/ticket/assignment-dialog.test.tsx`; `bun run --cwd apps/web typecheck` | T11 |
| T13 | fe | FE | ui | `apps/web/src/features/ticket/components/queue/` (threshold constants and width classes only) | `frontend-ui` | BR1 (N3) | Orchestrator measure after T10–T12: `scrollWidth` equals `clientWidth` at 1024 and 1280 px in both tabs (AC1, AC2), with a 100-character title and a 60-character department (AC3), and at 1440 px with the sidebar collapsed; the worker sets the measured thresholds. If the five core columns cannot fit 718 px, stop and ask the user which column moves next (`ui.md` → width rules). `bun run --cwd apps/web test:ui src/test/ticket`; `bun run --cwd apps/web typecheck`. Skip with a ledger row when T10 already passes | T12 |
| T14 | fe | FE | self-review | `docs/reviews/2026-12-24-fiori-ticket-assignment-fe-security.md` | `frontend-security-review` | – | Affected tests and `bun run --cwd apps/web typecheck` green; `bun scripts/check-parity.ts --strict` (no new feature folder); security evidence file; ledger row `self-review FE`. No full gate here | T13 |
| T15 | fe | FE | hand-off | – | none (hand-off) | – | CODE track review (`agy:gemini-4-neon-high`) `APPROVED`; track branch merged into `feature/fiori-ticket-assignment` with `git merge --no-ff` (O7); next ARC (Mikael Aditya N). FE stops | T14 |
| T16 | docs | ARC | docs | `docs/DESIGN.md` (DS-G03 date line, DS-L08 pop-in line, Known Deviations), `docs/design.rules.json` (DS-G03 and DS-L08 text), `docs/modules/ticket/assignment/ui.md` (status `implemented`), `docs/prd/README.md` (row `qa`, `Next: QA`) | `module-documentation` | BR9, A2 (N5) | `bun run check:workflow`; `bun -e 'JSON.parse(await Bun.file("docs/design.rules.json").text())'`; `rg -n -e "planned \(" -e ", planned\)" docs/modules/ticket/assignment/ui.md` shows no item of this plan; committed before the CODE branch review | T15 |
| T17 | docs | ARC | hand-off | – | none (hand-off) | – | Records commit; next QA (Mikael Aditya N). ARC stops | T16 |
| T18 | qa | QA | black box | `docs/qa/2026-12-24-fiori-ticket-assignment.md` → Black box; evidence in `.design-board/fiori-ticket-assignment-qa/` | `frontend-testing` | – | One BB case per AC1–AC16. The `sap-fiori` inspector with minted sessions on `ticketing_uiaudit` at 390, 768, 1280 px with the tab walk; CDP width measure at 1023, 1024, 1280, 1440 px; every row PASS | T17 |
| T19 | qa | QA | white box | `docs/qa/2026-12-24-fiori-ticket-assignment.md` → White box, Security review | `frontend-security-review`, `frontend-code-review` | – | One WB row per BR1–BR11 with `path:line` and its test; security evidence file PASS; CODE branch review `APPROVED` | T17 |
| T20 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`; QA final review round `APPROVED` (`.agents/prompt-review.md` → Team mode) | T18, T19 |
| T21 | qa | QA | hand-off | `docs/qa/2026-12-24-fiori-ticket-assignment.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish`, end stop to the user. QA stops | T20 |

Notes:
- N1 (pin controls, BR3): an opt-out prop on `DataTable` hides `ColumnPinControl` in every
  header. Pins from `defaultPinning` still apply. Default stays on, so the 6 other callers keep
  their controls (AC6). The queue passes it.
- N2 (focus, BR2): `usePinnedColumnLayout` (`use-column-pinning.ts`) already measures the
  pinned columns. Write `scroll-padding-inline-start` (start pins plus `stickyFirstColumn`),
  `-inline-end` (end pins), and `scroll-padding-top` (sticky `thead`) on the scroll container,
  each clamped to half of its client size (W3C technique C43). After T6 the orchestrator checks
  a real browser: Tab through a scrolling table (Log Aktivitas at 1024 px) and through the
  buttons of a pinned column. If a focus inside a pinned column makes `scrollLeft` jump, replace
  the inline padding with a `focusin` handler that scrolls only non-pinned cells clear of the
  pinned widths.
- N3 (pop-in, BR1): a column opts in with a meta flag; `DataTable` takes a container-width
  threshold. Below it, those columns are hidden and one extra row per data row (`td`
  `colSpan` over the visible columns) lists "header: cell" pairs, " · " between pairs, wrapping.
  Measure the container with a `ResizeObserver`, not the viewport. A fixed threshold per view
  avoids a show-hide loop. Start in pop-in mode until a positive width arrives (the wrapper is
  `hidden lg:block`, so its width is 0 below `lg`). The pop-in row has no `border-b` between it
  and its data row, shares the row hover, and holds a `dl`. The same meta also carries an end
  alignment for the header content (`justify-end`) and the cells (`text-right`). The queue passes `virtualize={false}` today; pop-in may require it.
  Order and labels come from the column `meta.label` or the string header (L100). T13 sets the
  final thresholds from the orchestrator's measure.
- N4 (filter label, BR8): the trigger shows "<field>: <value>"; for the "all" item it shows the
  "all" label as today. The `aria-label` stays the field name, so the visible text contains it
  (WCAG 2.5.3). "Antrean Saya" passes its field names too (ASSUMPTION A1).
- N5 (dates, BR9): the queue date columns use the end-alignment column meta of T7
  (`justify-end` on the header content, `text-right` on the cells) plus `tabular-nums`. The
  "Target" cell wrapper (`queue-rows.tsx:101-104`, a flex row with the date and the mark)
  adds `justify-end`. A date in the pop-in line keeps `tabular-nums` and reads left to right.
  T16 adds to DS-G03: "Dates and times align right with tabular figures in a table that a
  change touches; other tables are a Known Deviation" (A2).
- N6 (Sheet, BR4): `Sheet side="bottom"`, at most 90dvh, the field area scrolls between header
  and footer. Pending choices live in local state, seeded from the applied query on each open.
  "Terapkan" calls the existing `update` with every pending filter and `page: 1`. Every other
  close drops the pending state. When the window reaches `lg`, close the `Sheet` and move the
  focus to the search field (today's `onCloseAutoFocus` rule, `queue-filters.tsx:98-103`).
- N7 (focus, BR10): `SelectForm` stays as it is (shared, three callers; DESIGN r1 F1). In
  `onOpenAutoFocus` of `DialogContent`, prevent the default and focus the PIC trigger when it is
  enabled, else the dialog content itself. When the staff list arrives and the focus is still
  on the dialog content, focus the PIC trigger. Without PIC (edit without transfer), keep the
  Radix default.
- N8 (worker scope): the `Files` cell is the minimum list. A task may also edit another file
  under `apps/web/src/` when its BR and note clearly cover it; the worker report names it and
  the CODE review checks it (as foundation N4).
- N9 (skills): DESIGN Change Process item 4 asks to sync `frontend-ui` and `frontend-design`
  when a rule changes. The DS-G03 mirrors are `frontend-design/SKILL.md:92` and
  `frontend-ui/references/data-table.md:157`; `data-table.md` should also document the pop-in
  and pin opt-out props. Another session edits `.agents/skills/` now (user: no skill edits
  except a new lesson). The start bundle asked: edit these lines in T16, or a follow-up branch
  after `docs/lessons-fold-2026-12-24` merges. User answer 2026-12-24: follow-up branch; the PR
  text lists it. The in-branch answer adds the two skill files to the T16 `Files` and to the `docs` row of `## Ownership` in the approval commit. The pin control still uses a `title` attribute
  (`column-pin-control.tsx:29`, DS-N04) on tables that keep it: follow-up for the DataTable
  Fiori branch.

- N10 (worker dispatches, orchestrator O4 and O6): the browser checks need the orchestrator,
  so the `fe` track runs in three dispatches, each ending with `Outcome: checkpoint`.
  Dispatch 1: T6, then the N2 browser check. Dispatch 2: T7–T12 (plus an N2 fallback when the
  check needs it), then the CDP width measure at 1024, 1280, and 1440 px. Dispatch 3: T13
  (when the measure needs it) and T14.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| fe | FE holder, executor codex:gpt-6.2-sol | `/Users/mandalika/orca/workspaces/ticketing/fiori-ticket-assignment-fe` / `feature/fiori-ticket-assignment-fe` | `apps/web/src/` (`components/`, `features/`, `test/`), the security evidence file `docs/reviews/2026-12-24-fiori-ticket-assignment-fe-security.md` | `apps/api/`, `packages/`, `docs/` except that file, `.agents/` |
| docs | ARC (this session) | `feature/fiori-ticket-assignment`, after the track merges | the files of T16, this plan's ledger, review records | `apps/*/src/`, `packages/`, `.agents/skills/` |
| qa | QA (the holder's session) | `feature/fiori-ticket-assignment`, after the records commit | `docs/qa/2026-12-24-fiori-ticket-assignment.md`, its review records, this plan's ledger | `apps/`, `packages/`, `docs/modules/` |

## Execution Context

- Plan approved: user, 2026-12-24 (start bundle: design and plan, DESIGN r3 and PLAN r2 APPROVED; BR10 rewording approved)
- Execution mode: 1 (Full execution; user, 2026-12-24)
- Transport: `cli` (this session is not an Orca terminal)
- Orchestrator: claude:opus-5-5 (this session)
- Doc author: claude:opus-5-5 (this session), for SA and ARC = Mikael Aditya N
- Doc reviewer: agy:gemini-4-neon-high (effort high in the model id, L231), `--mode plan --sandbox`, background, timeout 2400000 ms (L232)
- Main executor (the only track, `fe`): codex:gpt-6.2-sol, effort medium (`-c model_reasoning_effort=medium`), user 2026-12-24. Launched only with `env CODEX_HOME=/Users/mandalika/.codex` (the Pro/Max login), never the Orca `CODEX_HOME` (user, 2026-12-24; L218)
- Parallel executors: `be = none` (no backend track); `fe` = the Main executor
- Worker permission flag: `--dangerously-bypass-approvals-and-sandbox`, approved by the user 2026-12-24 for the track worktree `/Users/mandalika/orca/workspaces/ticketing/fiori-ticket-assignment-fe` only (L092). The worker spec limits writes to the `fe` ownership row
- Code reviewer: agy:gemini-4-neon-high, `--mode plan --sandbox`. Slices split by author family: Codex-written files go to AGY; files this session writes (records, fixes by Claude) go to a non-Claude reviewer, AGY
- Review cap: 3
- Finish: push + draft PR into `dev` + CI check. The user merges
- GitHub tracking: no
- Team mode: team
- Positions: SA=Mikael Aditya N; ARC=Mikael Aditya N; BE=n/a; FE=Mikael Aditya N; QA=Mikael Aditya N
- QA report: `docs/qa/2026-12-24-fiori-ticket-assignment.md` (AC1–AC16 of `## Discovery`)
- Contract SHA: n/a (no schema, contract, or permission change)
- Fork SHA (track worktree starts here): 762ceed3 (worktree `/Users/mandalika/orca/workspaces/ticketing/fiori-ticket-assignment-fe`, branch `feature/fiori-ticket-assignment-fe`)
- Base commit: b09f11d8 (`origin/dev`)
- Environment per track: `fe` runs Vitest and `tsc` only: no database, no `REDIS_DB`, no server. QA browser check: scratch database `ticketing_uiaudit`, Redis port 6390 DB 13 (`/tmp/ui-audit/env.sh`), API from the main checkout, web from the branch under test

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | T2 | claude:opus-5-5 (Mikael Aditya N) | b09f11d8 → b735ed96 | – | – | `feature-discovery/references/coverage.md` §2 and §4: every BR has an AC; rejecting rules have a negative AC (AC3, AC6, AC7); `ui.md` Elements rows name data and AC |
| review-DESIGN | r1 | agy:gemini-4-neon-high | b735ed96 | `agy --mode plan --sandbox` | REVISE, b735ed96, 4 high + 4 medium + 1 low open | [design r1](../reviews/2026-12-24-fiori-ticket-assignment-design-r1.md) |
| task | design r1 fix | claude:opus-5-5 (SA, ARC) | 56e54880 → next commit | – | – | F1–F8 fixed, F9 in part; BR10, AC4, AC14, AC15 reworded; N2, N3, N7, N9 updated |
| review-DESIGN | r2 | agy:gemini-4-neon-high | fd0e7211 | `agy --mode plan --sandbox` (delta) | REVISE, fd0e7211, 1 medium + 1 low open | [design r2](../reviews/2026-12-24-fiori-ticket-assignment-design-r2.md) |
| task | design r2 fix | claude:opus-5-5 (ARC) | fd0e7211 → next commit | – | – | N5 aligned with N3 and `ui.md`; filter citation fixed |
| review-DESIGN | r3 | agy:gemini-4-neon-high | 1a0cd7a0 | `agy --mode plan --sandbox` (fix diff) | APPROVED, 1a0cd7a0, 0 open | [design r3](../reviews/2026-12-24-fiori-ticket-assignment-design-r3.md) |
| review-PLAN | r1 | agy:gemini-4-neon-high | fd0e7211 | `agy --mode plan --sandbox` | REVISE, fd0e7211, 3 high + 2 medium + 2 low open | [plan r1](../reviews/2026-12-24-fiori-ticket-assignment-plan-r1.md) |
| task | plan r1 fix | claude:opus-5-5 (ARC) | 29b4973c → next commit | – | – | T6, T7, T9–T13, T16, N9 fixed; N10 dispatches; F5 already fixed in 1a0cd7a0 |
| self-review ARC | T4 | claude:opus-5-5 (Mikael Aditya N) | 7be7728e | `bun .agents/skills/design-board/scripts/render-board.ts --plan docs/plans/2026-12-24-fiori-ticket-assignment.md --module docs/modules/ticket/assignment` | 0 | `feature-plan` checklist: owner, skill, rules, and Verification on every task; BR1–BR11 and AC1–AC16 each map to a task (AC10 and AC16 through the T18 black box); cited test files opened by the PLAN reviewer; board renders without a plan-graph warning |
| review-PLAN | r2 | agy:gemini-4-neon-high | 7be7728e | `agy --mode plan --sandbox` (delta) | APPROVED, 7be7728e, 0 open | [plan r2](../reviews/2026-12-24-fiori-ticket-assignment-plan-r2.md) |
| launch | O3 readiness | orchestrator (claude:opus-5-5) | 762ceed3 | – | – | Codex 0.179.0 `gpt-6.2-sol` with the Pro/Max home passed the `transports.md` §4 worker probe on 2026-12-24 (foundation plan ledger, O3 smoke test); same CLI version and account, no new probe |
| verify | baseline | orchestrator (claude:opus-5-5) | 762ceed3 | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate`; `bun run --cwd apps/web test:ui` | 0; 0 | Fe worktree before T6: conventions 0 error; arch 10/10; logic 856/856 (116 files); typecheck pass; UI 777/777 (83 files) |
| launch | T6 (dispatch 1) | codex:gpt-6.2-sol (medium, Pro/Max home) | 762ceed3 → c71f4592 | `env -u DATABASE_URL -u REDIS_HOST -u REDIS_PORT -u REDIS_DB CODEX_HOME=/Users/mandalika/.codex codex exec --dangerously-bypass-approvals-and-sandbox -C <fe wt> -m gpt-6.2-sol -c model_reasoning_effort=medium -o /tmp/fiori-assign/fe/out-1.txt - < /tmp/fiori-assign/fe/spec-1.txt` | 0; Outcome: checkpoint (T6, N2) | Report `/tmp/fiori-assign/fe/out-1.txt`; N8 file added: `column-pin-control.tsx` (`aria-hidden` on the icon) |
| task | T6 | codex:gpt-6.2-sol | 762ceed3 → c71f4592 | `test:ui src/test/components/table`; `test:logic src/test/components/table`; `typecheck` | 1 → 0; 1 → 0; 0 | RED: padding `['', '', '']`, pin controls length 2; GREEN UI 48/48, logic 37/37 (AC4–AC6). Orchestrator reran `test:logic src/test/components/table`: 37/37 |
| verify | N2 browser check | orchestrator (claude:opus-5-5) | c71f4592 | CDP focus walk (`/tmp/fiori-assign/tools/focus-walk.js`) on `/ticket/assignment?view=assigned` at 1280 px; `inspect.mjs --widths 1280` with the tab walk | 0 FAIL | Scroll padding end 207.9px, top 45px. "Atur pin Target" scrolls `scrollLeft` 0 → 168 and stays visible; focus inside the pinned "Aksi" column never changes `scrollLeft` (no jump). Inspector: `focus-obscured` FAIL of the baseline is gone; one AAA `focus-partly-obscured` WARN on ticket links while scrolled (T10 removes the scroll). No N2 fallback. Log Aktivitas at 1024 px does not scroll, so it was not a test case |
| launch | T7–T12 (dispatch 2) | codex:gpt-6.2-sol (medium, Pro/Max home) | c71f4592 → 0b573cc2 | same command as dispatch 1 with `/tmp/fiori-assign/fe/spec-2.txt` and `-o /tmp/fiori-assign/fe/out-2.txt` | 0; Outcome: checkpoint (T7–T12) | Report `/tmp/fiori-assign/fe/out-2.txt`. N8 files: `assignment-permissions.test.tsx` (T9, T11), `filter-select.tsx` (Sheet trigger height), `queue/index.tsx` (removed `total` prop) |
| task | T7 | codex:gpt-6.2-sol | c71f4592 → 425c8ca2 | `test:ui` table suite; `typecheck` | 1 → 0; 0 | Pop-in before the first measure, pair order, empty value, end alignment |
| task | T8 | codex:gpt-6.2-sol | 425c8ca2 → ca8e8518 | `test:ui` table suite; `typecheck` | 1 → 0; 0 | AC11: tooltip on focus, 44 px target class |
| task | T9 | codex:gpt-6.2-sol | ca8e8518 → 36463987 | `test:ui src/test/ticket`; `typecheck` | 1 → 0; 0 | AC13: "Label: value" in the queue and in Antrean Saya (`worklist.test.tsx`) |
| task | T10 | codex:gpt-6.2-sol | 36463987 → 97eb17b8 | `test:ui src/test/ticket`; `typecheck` | 1 → 0; 0 | AC5, AC12, AC14; CDP measure by the orchestrator (next row) |
| task | T11 | codex:gpt-6.2-sol | 97eb17b8 → 0eda2497 | `test:ui src/test/ticket`; `typecheck` | 1 → 0; 0 | AC7–AC9: Sheet draft, "Terapkan", focus when the width reaches `lg` |
| task | T12 | codex:gpt-6.2-sol | 0eda2497 → 0b573cc2 | `test:ui` dialog and callers; `typecheck` | 1 → 0; 0 | AC15. Worker end check: ticket 395, components 125, tsc pass. Orchestrator reran `test:ui src/test/ticket`: 395/395 |
| verify | T13 CDP measure | orchestrator (claude:opus-5-5) | 0b573cc2 | `node /tmp/fiori-assign/tools/eval.mjs <browser> /ticket/assignment?view=<view> <width> table.js, minw.js, long.js`; scratch DB: titles of TKT-1 and TKT-7 at 100 characters, department "keuangan" display name at 60 characters | 0 | `scrollWidth` = `clientWidth` in every case. Assigned: 1024 (718, pop-in), 1280 (974, pop-in), 1440 (1134, still pop-in), 1600 (1294, full), 1920 (1614, full). Unassigned: 1024 (718, pop-in), 1280 (974, full), 1600 (1294, full). Long titles wrap inside the row (row height 145 px at 1024). Full-mode `min-content` width: assigned 897 px, unassigned 647 px. Result: 1440 px assigned stays in pop-in against `ui.md` ("expected from 1440 px"), so T13 runs (dispatch 3) |
| launch | T13–T14 (dispatch 3) | codex:gpt-6.2-sol (medium, Pro/Max home) | 0b573cc2 → 0e2c232b | same command as dispatch 1 with `/tmp/fiori-assign/fe/spec-3.txt` and `-o /tmp/fiori-assign/fe/out-3.txt` | 0; Outcome: succeeded | Report `/tmp/fiori-assign/fe/out-3.txt` |
| task | T13 | codex:gpt-6.2-sol | 0b573cc2 → 0fffe9df | `test:ui src/test/ticket`; `typecheck` | 1 → 0; 0 | `ASSIGNED_POP_IN_THRESHOLD` 1142 → 1100 (BR1, N3); RED: five headers at a stubbed 1134 px container, GREEN: nine headers and no pop-in row; 395/395. Orchestrator reran `ticket-queue.test.tsx` 26/26 and the CDP measure: 1440 px assigned shows all nine columns, `scrollWidth` = `clientWidth` = 1134; 1024 and 1280 px stay in pop-in with no sideways scroll |
| self-review FE | T14 | codex:gpt-6.2-sol (Mikael Aditya N) | 0fffe9df → 0e2c232b | `test:ui src/test/ticket`; `test:ui src/test/components/table`; `typecheck`; `bun scripts/check-parity.ts --strict`; `bun run check:security -- --base <merge base> --head HEAD` | 0; 0; 0; 0; 0 | `frontend-security-review` checklist: no finding. [FE security evidence](../reviews/2026-12-24-fiori-ticket-assignment-fe-security.md) (on the track branch until T15). `security-quality: PASS (29 changed files, 1 security scope(s))` |
| review-CODE | track fe r1 | agy:gemini-4-neon-high | 0e2c232b | `agy --mode plan --sandbox` (diff `b09f11d8..0e2c232b`) | REVISE, 0e2c232b, 2 medium + 2 low | [code track r1](../reviews/2026-12-24-fiori-ticket-assignment-code-track-r1.md). F1, F2, F4 accepted (fix dispatch 4); F3 rejected as follow-up |
| launch | fix F1, F2, F4 (dispatch 4) | codex:gpt-6.2-sol (medium, Pro/Max home) | 0e2c232b → ad693fa8 | same command as dispatch 1 with `/tmp/fiori-assign/fe/spec-4.txt` and `-o /tmp/fiori-assign/fe/out-4.txt` | 0; Outcome: succeeded | Report `/tmp/fiori-assign/fe/out-4.txt` |
| fix | CODE track r1 F1 | codex:gpt-6.2-sol | 0e2c232b → dee058ce | `test:ui src/test/ticket/ticket-queue.test.tsx` and the worklist tests | 1 → 0 | BR8: a filter value without a label shows `allLabel` ("Memuat staf IT..."), desktop and Sheet |
| fix | CODE track r1 F2 | codex:gpt-6.2-sol | dee058ce → ff83493b | `test:ui src/test/components/table` and the table callers | 1 → 0 | WCAG 1.3.1: each `dl > div` holds only `dt` and `dd`; the separator sits in `dd`, `aria-hidden` |
| fix | CODE track r1 F4 | codex:gpt-6.2-sol | ff83493b → ad693fa8 | `test:ui src/test/ticket/assignment-dialog.test.tsx` and the dialog callers | 1 → 0 | BR10: PIC autofocus only at open; after a 422 the focus stays on the dialog background. Final: ticket UI 398, components 125, web gate 0 (logic 857, arch 10, typecheck) with one advisory F003 warning (`assignment-dialog.tsx` 401 lines, 379 at base), `check:security` PASS. Orchestrator reran the dialog and pop-in tests: 62/62 |
| review-CODE | track fe r2 | agy:gemini-4-neon-high | ad693fa8 | `agy --mode plan --sandbox` (delta `0e2c232b..ad693fa8`) | REVISE, ad693fa8, 2 medium | [code track r2](../reviews/2026-12-24-fiori-ticket-assignment-code-track-r2.md). r1 F1, F2, F4 fixed; r2 F1 (FD05 `prefetchQuery` in a test, confirmed by `verify-greps.ts`) and r2 F2 (F003, 401 lines) accepted |
| launch | fix r2 F1, F2 (dispatch 5) | codex:gpt-6.2-sol (medium, Pro/Max home) | ad693fa8 → 17e6914c | same command as dispatch 1 with `/tmp/fiori-assign/fe/spec-5.txt` and `-o /tmp/fiori-assign/fe/out-5.txt` | 0; Outcome: succeeded | Report `/tmp/fiori-assign/fe/out-5.txt` |
| fix | CODE track r2 F1 | codex:gpt-6.2-sol | ad693fa8 → ab915a46 | `bun .agents/skills/frontend-verify/scripts/verify-greps.ts` | 1 → 0 | FD05: the dialog test seeds the staff cache with `client.query` |
| fix | CODE track r2 F2 | codex:gpt-6.2-sol | ab915a46 → c1985b54 | `bun run --cwd apps/web check`; dialog UI tests before and after | 0; 61 → 61 | FA08: initial PIC focus moved to `use-initial-pic-focus.ts`; dialog 401 → 385 lines; 0 error, 0 warn |
| fix | FE security evidence re-review | codex:gpt-6.2-sol | c1985b54 → 17e6914c | `bun run check:security -- --base <merge base> --head HEAD` | 0 | `Re-review:` line updated to 30 changed files, PASS. Orchestrator reran `verify-greps.ts` (no hit, 669 added lines) and the dialog tests (61/61) |
| review-CODE | track fe r3 | agy:gemini-4-neon-high | 17e6914c | `agy --mode plan --sandbox` (delta `ad693fa8..17e6914c`) | APPROVED, 17e6914c, 0 open (r1 F3 low: follow-up) | [code track r3](../reviews/2026-12-24-fiori-ticket-assignment-code-track-r3.md) |
| hand-off | T15 | claude:opus-5-5 (orchestrator for FE, Mikael Aditya N) | 17e6914c → 9bf1380c | `git merge --no-ff --no-edit feature/fiori-ticket-assignment-fe` | 0 | CODE track review APPROVED (r3). Track merged into `feature/fiori-ticket-assignment` without conflict. Next: ARC (Mikael Aditya N). FE stops |
| task | T16 | claude:opus-5-5 (ARC) | 9bf1380c → next commit | `bun run check:workflow`; `bun -e 'JSON.parse(await Bun.file("docs/design.rules.json").text())'`; `rg -n -e "planned \(" -e ", planned\)" docs/modules/ticket/assignment/ui.md` | 0; 0; no item of this plan | DESIGN.md: DS-G03 date line, DS-L08 pop-in line, two Known Deviations rows (DS-G03 untouched tables, DS-N04 pin control `title`). design.rules.json: DS-G03 and DS-L08 messages. ui.md: Fiori benchmark `implemented`, measured thresholds, three "planned" markers removed. PRD row `qa`, `Next: QA` |
| hand-off | T17 | claude:opus-5-5 (ARC) | T16 commit | – | – | Records commit; next QA (Mikael Aditya N). ARC stops |
| verify | O7 baseline | orchestrator (claude:opus-5-5) | 99d30c93 | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate`; `bun run --cwd apps/web test:ui`; `bun .agents/skills/frontend-verify/scripts/verify-greps.ts`; `bun scripts/check-parity.ts --strict`; `bun run check:security -- --base "$(bun scripts/branch-base.ts --merge-base)" --head HEAD` | 0; 0; 0; 0; 0 | Gate: conventions 0 error 0 warn, arch 10/10, typecheck pass, logic 857/857 (116 files). UI 791/791 (84 files). Greps: no hit (669 added lines). Parity 0 error 0 warn. `security-quality: PASS (35 changed files, 1 security scope(s))`; differs from the evidence `Re-review:` (30 files) → evidence dispatch 6. No build: no route, config, or dependency change |
| launch | evidence update (dispatch 6) | codex:gpt-6.2-sol (medium, Pro/Max home) | 17e6914c → 794686c2 | same command as dispatch 1 with `/tmp/fiori-assign/fe/spec-6.txt` and `-o /tmp/fiori-assign/fe/out-6.txt` | 0; Outcome: succeeded | `Re-review:` names the integrated scan (35 files) and the track scan (30 files). Merged with `git merge --no-ff`; orchestrator rescan on the merge: `security-quality: PASS (35 changed files, 1 security scope(s))`, same as `Re-review:` |
| review-CODE | branch r1 | agy:gemini-4-neon-high | 684177ae | `agy --mode plan --sandbox` (diff `b09f11d8..684177ae`) | APPROVED, 684177ae, 3 low | [code branch r1](../reviews/2026-12-24-fiori-ticket-assignment-code-branch-r1.md). F1, F2 fixed in this commit (DESIGN.md Known Deviations rule IDs; ui.md width rules); F3 no change |
| qa | T18 black box run 1 | orchestrator for QA (claude:opus-5-5, Mikael Aditya N) | 94ba2b7d | Vite from the feature worktree; CDP `table.js`, `page1023.js`, `small.js`, `ac16.mjs`; `inspect.mjs --widths 390,768,1280` on both views (`.design-board/fiori-ticket-assignment-qa/`) | 1 (inspector) | No sideways scroll at 1024/1280/1440 in both views; cards at 1023 with no page scroll; AC16 keeps `view`, `priority`, `take`, `page` from 1280 to 390. Inspector: no `touch-target` (AC10), no pager `icon-tooltip` (AC11), no `focus-obscured` (AC4). Out of scope: `contrast` FAIL only in the emulated dark modes (dark mode not implemented, `AGENTS.md`), TanStack Devtools button (dev only). Low findings Q1 (pop-in labels bold), Q2 (department larger in the pop-in line), Q3 ("Dibuat" wraps to three lines in full mode) → fix dispatch 7 |
| launch | fix Q1–Q3 (dispatch 7) | codex:gpt-6.2-sol (medium, Pro/Max home) | 794686c2 → c9a0a8c7 | same command as dispatch 1 with `/tmp/fiori-assign/fe/spec-7.txt` and `-o /tmp/fiori-assign/fe/out-7.txt` | 0; Outcome: succeeded | Report `/tmp/fiori-assign/fe/out-7.txt`; track merged the feature branch first (b73d87d4) |
| fix | QA Q1 | codex:gpt-6.2-sol | b73d87d4 → 9d8714fb | `test:ui src/test/components/table/data-table-pop-in.test.tsx` | 1 → 0 | Pop-in labels: regular weight, `text-muted-foreground` |
| fix | QA Q2 | codex:gpt-6.2-sol | 9d8714fb → 044aa038 | `test:ui src/test/ticket/ticket-queue.test.tsx` | 1 → 0 | Department inherits the pop-in line size; full cell and cards unchanged |
| fix | QA Q3 | codex:gpt-6.2-sol | 044aa038 → c7f3432a | `test:ui src/test/ticket/ticket-queue.test.tsx` | 1 → 0 | "Dibuat" and "Target": the date part stays together (`whitespace-nowrap`), so a date breaks only before the time |
| fix | FE security evidence re-review | codex:gpt-6.2-sol | c7f3432a → c9a0a8c7 | `bun run check:security -- --base <merge base> --head HEAD` | 0 | `Re-review:` 36 files. Worker final: ticket UI 400/400, components 125/125, other table screens 69/69, web gate 0, greps no hit. Merged as 4733979a; orchestrator rescan PASS (36 files), the two changed test files 31/31 |
| qa | T18 black box run 2 | orchestrator for QA (claude:opus-5-5, Mikael Aditya N) | 4733979a | CDP widths (`/tmp/fiori-assign/qa/cdp-widths-run2.txt`); `inspect.mjs --widths 390,768,1280` (`.design-board/fiori-ticket-assignment-qa/run2/`); `interact.mjs` (Sheet at 390, assign dialog focus at 1280) | 1 (inspector, out-of-scope items only) | No sideways scroll at 1024/1280/1440; `label-bold` gone; "Dibuat" two lines at 1280. Sheet "Filter tiket" bottom, 44px controls. Assign dialog first focus on PIC |
| review-CODE | branch r2 | agy:gemini-4-neon-high | 4733979a | `agy --mode plan --sandbox` (delta `b73d87d4..c9a0a8c7` and the docs of 94ba2b7d) | APPROVED, 4733979a, 1 low | [code branch r2](../reviews/2026-12-24-fiori-ticket-assignment-code-branch-r2.md). F1 ("Diperbarui" without `QueueDate`) accepted → dispatch 8 |
| launch | fix branch r2 F1 (dispatch 8) | codex:gpt-6.2-sol (medium, Pro/Max home) | c9a0a8c7 → 568325c4 | same command as dispatch 1 with `/tmp/fiori-assign/fe/spec-8.txt` and `-o /tmp/fiori-assign/fe/out-8.txt` | 0; Outcome: succeeded | Report `/tmp/fiori-assign/fe/out-8.txt`; track merged the feature branch first (93479611) |
| fix | CODE branch r2 F1 | codex:gpt-6.2-sol | 93479611 → 61695381 | `test:ui src/test/ticket/ticket-queue.test.tsx` | 1 → 0 | "Diperbarui" renders through `QueueDate` (completes QA Q3); 31/31 |
| fix | FE security evidence re-review | codex:gpt-6.2-sol | 61695381 → 568325c4 | `bun run check:security -- --base <merge base> --head HEAD` | 0 | `Re-review:` 37 files. Merged as 48e5730c; orchestrator rescan `security-quality: PASS (37 changed files, 1 security scope(s))`, same line; `ticket-queue.test.tsx` 31/31 |
| verify | final (branch-finish §2 baseline) | orchestrator (claude:opus-5-5) | 48e5730c | `bun run check:bun`; `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate`; `bun run --cwd apps/web test:ui`; `bun .agents/skills/frontend-verify/scripts/verify-greps.ts`; `bun scripts/check-parity.ts --strict`; `bun run check:security -- --base <merge base> --head HEAD` | 0; 0; 0; 0; 0; 0 | Bun 1.4.5. Gate: 0 error 0 warn, arch 10/10, typecheck pass, logic 857/857. UI 794/794 (84 files). Greps: no hit (701 added lines). Parity 0 error 0 warn. Security PASS (37 files). No build: no route, config, or dependency change. CDP recheck: 1024 px 718 = 718, 1440 px 1134 = 1134 with all nine columns |
| review-CODE | branch r3 | agy:gemini-4-neon-high | 48e5730c | `agy --mode plan --sandbox` (delta `c9a0a8c7..568325c4`) | APPROVED, 48e5730c, 0 open | [code branch r3](../reviews/2026-12-24-fiori-ticket-assignment-code-branch-r3.md) |
| qa | T18 black box | orchestrator for QA (claude:opus-5-5, Mikael Aditya N) | 48e5730c | runs 1 and 2 above, width recheck at 48e5730c | – | BB1–BB17 PASS ([QA report](../qa/2026-12-24-fiori-ticket-assignment.md)); Q1–Q3 low fixed |
| qa | T19 white box | orchestrator for QA (claude:opus-5-5, Mikael Aditya N) | 48e5730c | code reading with `path:line`; final `test:ui` and gate | 0 | WB1–WB11 PASS; FE security evidence PASS; CODE branch review APPROVED (r3) |
| self-review QA | T20 | orchestrator for QA (claude:opus-5-5, Mikael Aditya N) | 48e5730c | `docs/qa/README.md` checklist | – | Every AC has a BB row, every BR a WB row with `path:line` and its test; findings with owner and fix commit; observations O1–O4 named with their follow-up; no secret in the evidence. QA final review round next |
| review-QA | final r1 | agy:gemini-4-neon-high | 465d4016 | `agy --mode plan --sandbox` (diff `b09f11d8..465d4016`, QA report, every review file) | APPROVED, 465d4016, 1 low | [qa final r1](../reviews/2026-12-24-fiori-ticket-assignment-qa-final-r1.md). F1 (WB line ranges) fixed in this commit |
| task | lessons close-out | claude:opus-5-5 (orchestrator) | 465d4016 → 88748234 | `bun .agents/skills/lessons-learned/scripts/lessons.ts check` | 0 | New: L238 (CODE track r1 F1), L239 (r1 F2), L240 (r1 F4). No new lesson: CODE track r2 F1 is a repeat of L089 (fix specs 4 and 5 did not copy the `worker-spec.md` final checks; specs 5–8 list `verify-greps.ts`); the unquoted heredoc of the branch r1 spec is a repeat of L119 (review specs since then use plain text or a quoted heredoc); r2 F2 (F003) was a gate warning the worker reported, fixed in the next round; branch r1 F1, F2 and QA Q1 are one-step slips; Q2, Q3, and branch r2 F1 repeat L235 (list every column of the class) |
| merge | origin/dev | claude:opus-5-5 (orchestrator) | 88748234 → d468407a | `git merge --no-edit origin/dev`; `lessons.ts merge-check`; `lessons.ts check`; `bun run check:workflow` | conflict in `docs/lessons/README.md` → resolved; 1; 0; 0 | `lessons-learned` → Merge two branches: kept the dev rows (L217–L237 folded by #220) and appended L238–L240; no renumber (dev added no new id). `merge-check` reports "ours L237 missing": L237 existed at the base, dev folded it with a reworded rule into `transports.md`; `check` passes |
| review-QA | final r2 | agy:gemini-4-neon-high | 0610f6bd | `agy --mode plan --sandbox` (delta: lessons, lessons index after the dev merge, QA report fix, ledger rows) | APPROVED, 0610f6bd, 1 low | [qa final r2](../reviews/2026-12-24-fiori-ticket-assignment-qa-final-r2.md). Correction of the lessons close-out row: fix spec 4 did not copy the `worker-spec.md` final checks; code fix specs 5, 7, and 8 list `verify-greps.ts`; spec 6 was an evidence-only edit |
| hand-off | T21 | orchestrator for QA (claude:opus-5-5, Mikael Aditya N) | 0610f6bd | `bun scripts/check-protected-branch.ts`; `bun run check:positions -- --base <merge base> --head HEAD`; `bun scripts/check-commit-msg.ts --range <base>..HEAD`; `bun run check:security -- --base <merge base> --head HEAD` | 0; 0; 0; 0 | QA sign-off in the [QA report](../qa/2026-12-24-fiori-ticket-assignment.md) (PASS). Positions: 56 commits, 0 error. Commit subjects ok (2 length warnings on git's default merge subjects). Security PASS on the head after the dev merge. Readiness: Ready for PR (final verify at code head 48e5730c, ledger row `verify | final`). Finish: push + draft PR into `dev` + CI check |
