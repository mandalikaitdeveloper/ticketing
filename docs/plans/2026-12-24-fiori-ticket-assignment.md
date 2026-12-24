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
  `features/ticket/components/filter-select.tsx` (also used by "Antrean Saya"),
  `features/ticket/components/assignment/assignment-dialog.tsx`,
  `components/ui/table/{data,data-table-grid,data-table-pagination}.tsx` (every `DataTable`),
  `docs/DESIGN.md` (DS-G03 dates), `docs/modules/ticket/assignment/ui.md`.

### Codebase findings

Exists:
- Route `apps/web/src/app/(application)/ticket/assignment.tsx`: guard `ticketReadAll`, search
  `QueryTicketAssignmentSchema`, loader `ticketQueries.assignments`.
- Page `features/ticket/components/queue/index.tsx:71-124`: title block, `Tabs` with
  `max-lg:min-h-11` triggers, `QueueFilters`, toolbar "Tiket (n)" plus "Muat Ulang"
  (`size="sm"`, 32px at every width, `:90`), skeleton, error, and the empty texts of DS-G06.
- Filters `queue-filters.tsx:84-131`: filter row from `lg` (`lg:bg-muted/50`); below `lg` a
  `Dialog` with `fullScreenBelowSm`. Each `FilterSelect` calls `update` at once, so a choice
  writes the URL at once (`:75-81`). "Lihat n tiket" only closes (`:116-118`). Badges of the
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
| BR10 | When the assign dialog opens, the first focus is in the PIC field, also while the staff list loads | `ticket/assignment/ui.md` → Assign dialog; audit C-07; user answer 2026-12-24 | `assignment-dialog.tsx` | planned |
| BR11 | The list stays paged with 20 rows per page in both tabs; the data, order, and URL state do not change | user answer 2026-12-24 (ui.md → List loading mode, 2026-12-16) | queue | planned |

### Acceptance criteria

| ID | BR | Example (Given / When / Then) | Screen | Proof |
|---|---|---|---|---|
| AC1 | BR1 | Given "Sudah Ditugaskan" with 6 rows at 1024 px, when the table shows, then its `scrollWidth` equals its `clientWidth`, and staff, priority, target, and update time are visible for each row | queue | QA black box (CDP measure) |
| AC2 | BR1 | Given "Belum Ditugaskan" at 1024 and 1280 px, when the table shows, then no sideways scroll | queue | QA black box |
| AC3 | BR1 | Negative: given a title of 100 characters and a department name of 60 characters at 1024 px, when the row shows, then the text wraps and the table still does not scroll sideways | queue | QA black box |
| AC4 | BR2 | Given a `DataTable` with a pinned end column that scrolls sideways, when Tab reaches a cell control under the pinned column, then the control scrolls into the visible part | any table | UI test + inspector (no `focus-obscured` FAIL) |
| AC5 | BR3 | Given the queue at 1280 px, when the headers show, then no "Atur pin …" button exists, and "Aksi" stays at the right edge | queue | UI test |
| AC6 | BR3 | Negative: given a table that does not opt out (Kategori), when it shows, then its pin controls stay | `/category` | UI test |
| AC7 | BR4 | Given 390 px, when the user opens "Filter", picks "Ditolak", and closes the `Sheet` without "Terapkan", then the URL and the list do not change | queue | UI test |
| AC8 | BR4 | Given 390 px, when the user picks "Ditolak" and taps "Terapkan", then the URL holds `status=rejected`, `page` is 1, the `Sheet` closes, and the badge "Ditolak" shows | queue | UI test |
| AC9 | BR4 | Given an applied filter, when the user opens the `Sheet` and taps "Atur Ulang", then the pending choices return to the defaults; the URL changes only after "Terapkan" | queue | UI test |
| AC10 | BR5 | Given 390 and 768 px, when the inspector runs, then no `touch-target` WARN names a queue control or a pager control | queue | QA black box (inspector) |
| AC11 | BR6 | Given the pager, when a pager button gets focus, then a `Tooltip` with its name shows | any paged list | UI test + inspector (no `icon-tooltip` WARN) |
| AC12 | BR7 | Given 390 px, when a screen reader lists the links of a card, then one link names the ticket number and title, and "Tugaskan" is a separate button | queue | UI test |
| AC13 | BR8 | Given 1280 px and status "Baru", when the filter row shows, then the trigger reads "Status: Baru"; with no choice it reads the "all" label | queue, Antrean Saya | UI test |
| AC14 | BR9 | Given 1280 px, when the table shows, then "Dibuat", "Target", and "Diperbarui" cells and headers align right with `tabular-nums` | queue | UI test + visual |
| AC15 | BR10 | Given a slow staff list, when "Tugaskan" opens the dialog, then the focus is in the PIC field, not on the radio "Tinggi" | assign dialog | UI test |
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
