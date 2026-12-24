# Fiori DataTable — plan

Branch: `feature/fiori-data-table` (from `origin/dev` 4c3717e7). Tier: Full (cross-module behavior:
the shared `DataTable` changes every list screen). Platform change: no module folder; the touched
modules get a delta in their `ui.md`. Design input: `docs/DESIGN.md` (DS-G02, DS-G03, DS-L08,
DS-B05, Known Deviations), [ADR 0028](../architecture/0028-responsive-fiori-merge.md), the FE
foundation ([plan](2026-12-24-fe-fiori-foundation.md)), the Penugasan Tiket branch
([plan](2026-12-24-fiori-ticket-assignment.md), [QA](../qa/2026-12-24-fiori-ticket-assignment.md)),
and this `## Discovery` section.

## Discovery

### Problem and impact

- **Problem.** The shared `DataTable` (`apps/web/src/components/ui/table/`) is below the Fiori
  benchmark in four places:
  1. The column pin control uses a `title` attribute as its tooltip (DS-N02, DS-B05; Known
     Deviation). `ColumnSettings` shows a pop-in column as hidden while the pop-in is active
     (CODE track r1 F3 of #221).
  2. Table text is 10 px (headers) and 11 px (cells, pop-in line, full-width row, scroll hint), below the
     Fiori 12 px minimum (`sap-fiori` inspector `small-text`).
  3. Dates align left in every table except the Penugasan Tiket queue (DS-G03 Known Deviation).
  4. Only the Penugasan Tiket queue has the pop-in (DS-L08). Other tables scroll sideways when the
     container is narrow.
- **Who has it.** Every user of a list screen: the Requester ("Tiket Saya"), the IT Staff ("Antrean
  Saya"), the IT Admin (Penugasan Tiket, Kategori, Hari Libur, Departemen, Log Aktivitas).
- **Outcome.** Every `DataTable` fits its container from 768 px up, with table text of 12 px or
  more, right-aligned dates, and a pin control with a `Tooltip`.
- **Success signal.** On each touched table, `scrollWidth` equals `clientWidth` at 768, 1024, 1280,
  and 1440 px with long text, wherever the screen shows the table. The `sap-fiori` inspector shows no
  new FAIL at 390, 768, and 1280 px, and no `small-text` element inside a table except badges and
  pills (BR3).
- **Non-goals.**
  - Object-cell cards on a phone (below 768 px) for Kategori, Hari Libur, Departemen, and Log
    Aktivitas (audit D-26). They stay in the DS-L08 Known Deviation (user answer Q4).
  - Badge and pill text sizes (`StatusPill` 9 px, `Badge` 10 px): they follow the app-wide 12 px
    target (user answer Q7).
  - Hiding "Kolom" and pinning on small lists (audit D-23).
  - Other audit findings on these screens (D-01 to D-22 except D-14).
  - The skill sync of the pop-in, filter `Sheet`, and L238–L240 rules (follow-up N9 of #221).
    This branch changes only the skill lines that its typography change makes wrong (user answer Q5).
  - Any backend, `@ticketing/shared`, permission, data, or list loading mode change.
- **Affected.** `apps/web/src/components/ui/table/**`; the column files and table call sites of
  `features/{category,holiday,department,activity-log}/components/` and
  `features/ticket/components/{index.tsx,table/columns.tsx}`, `features/ticket/work/components/worklist/worklist-rows.tsx`,
  `features/ticket/components/queue/queue-rows.tsx` (date option and thresholds); `docs/DESIGN.md`,
  `docs/design.rules.json`; the 9 px table lines of `frontend-ui` (`SKILL.md:115`,
  `references/data-table.md:140-157`, `references/design-tokens.md:76`); the `ui.md` of category,
  holiday, department, ticket, and ticket/work.

### Codebase findings

Exists (CodeGraph `callers DataTable`, 2026-12-24):

| Caller | Screen | Columns | Today |
|---|---|---|---|
| `features/category/components/index.tsx:106` | `/category` Kategori | KATEGORI, URUTAN, STATUS, AKSI (`table/columns.tsx`) | headers forced to 9 px by spans; URUTAN header left of its right cells (audit D-14) |
| `features/holiday/components/index.tsx:99` | `/holiday` Hari Libur | TANGGAL (identifier), NAMA, AKSI | headers 9 px spans |
| `features/department/components/index.tsx:77` | `/department` Departemen | Departemen, Status, Aksi | `renderToolbar` |
| `features/activity-log/components/index.tsx:72` | `/activity-log` Log Aktivitas | WAKTU, AKTIVITAS, EMAIL, DESKRIPSI | persisted columns; date left |
| `features/ticket/components/index.tsx:92` | `/ticket` Tiket Saya | Tiket, Status, Jenis, Prioritas, Target, Diperbarui | table from `md`, cards below; dates left |
| `features/ticket/work/components/worklist/worklist-rows.tsx:107` | `/ticket/worklist` Antrean Saya | Tiket, Pemohon, Status, Prioritas, Target, Diperbarui (not on `active`), Aksi | table from `lg`, cards below; dates left |
| `features/ticket/components/queue/queue-rows.tsx:146` | `/ticket/assignment` Penugasan Tiket | per view (ui.md) | pop-in, right dates through a local `dateColumnMeta` (`:104-107`) |

- `data-table-grid.tsx:104` cell `text-[11px] whitespace-nowrap`; `:268` header `text-[10px]
  font-black uppercase`; `:78` full-width row and `:124` pop-in line `text-[11px]`.
- Other text below 12 px in `components/ui/table/`: `data.tsx:379` scroll hint (11 px),
  `data.tsx:406,409` selection toolbar (10 px), `column-settings.tsx:39` panel heading (10 px),
  `data-table-pagination.tsx:57` (10 px), `sortable.tsx:25` (10 px).
- `ColumnMeta` (`data-table-grid.tsx:12-20`) has `label`, `popIn`, `align: "end"`, and
  `getCellClassName`. `align: "end"` already aligns the header content and the cell right.
- `column-pin-control.tsx:29` sets `title` on the trigger. `queue-rows.tsx:8-9` imports `Tooltip`
  and `useTooltipFocusReturn` for icon buttons: the pattern exists. Pin and unpin remount the
  header cell (`data-table-grid.tsx:167`), so a new `ColumnPinControl` gets the returned focus.
- `column-settings.tsx:89` reads `column.getIsVisible()`. `data.tsx:258-271` passes the grid
  visibility, where pop-in columns are `false`, into the table state. So the checkbox of a pop-in
  column reads unchecked while the pop-in is active.
- Pop-in switch: `data.tsx:137` (`popInThreshold`, container width, pop-in until the first positive
  measure). The pop-in line renders `meta.label` or a string header (`data-table-grid.tsx:84-90`).
- `DESIGN.md:273-279` Typography: "Metadata tabel" and "Header tabel" are `text-[9px]`; the code uses 10
  and 11 px. `DESIGN.md:884` lists "Minimum text size" as a target, not a rule.
- `frontend-ui/SKILL.md:115`, `references/data-table.md:140-157`, `references/design-tokens.md:76`
  repeat `text-[9px]` for table headers and metadata.
- No feature uses `renderSelectedActions`, `enableMultiSelect`, `renderFullWidthRow`,
  `stickyFirstColumn`, or `showFooter`; the tests do.
- List loading modes (unchanged): Kategori and Hari Libur unpaged (one page of all rows), the other five paged.

Observed (scratch DB `ticketing_uiaudit`, sidebar open, CDP, 2026-12-24; `/tmp/fiori-data-table/base/`):

| Table | 768 px (`sw`/`cw`) | 1024 px | 1280 px | 1440 px | min-content | Row height |
|---|---|---|---|---|---|---|
| Kategori | 668/668 | 668/668 | 924/924 | 1084/1084 | 619 | 53 |
| Hari Libur | 681/668 scroll | 681/668 scroll | 924/924 | 1084/1084 | 681 | 53 |
| Departemen | 718/718 | 718/718 | 974/974 | 1134/1134 | 431 | 57 |
| Log Aktivitas | 668/668 | 668/668 | 924/924 | 1084/1084 | 642 | 46 |
| Tiket Saya | 842/718 scroll | 842/718 scroll | 974/974 | 1134/1134 | 842 | 125 at 1024, 99 at 1280 |
| Antrean Saya (`active`) | cards | 718/718 | 974/974 | 1134/1134 | 675 | 122 at 1024, 90 at 1280 |
| Penugasan, Sudah Ditugaskan | cards | 718/718 (pop-in) | 974/974 (pop-in) | 1134/1134 | – | 85, 65, 91 |

- Every table: header 10 px, cell 11 px, header row 45 px (40 px on the queue).
- Inspector baseline at 390, 768, 1280 px: 0 FAIL on six screens. Log Aktivitas has 7 FAIL outside the
  table (`input-name`, gradient `h1`; audit D-03, D-04). `small-text` WARN on every screen (shell and table).
- The data is short. The scratch rows have no 100-character titles or 100-character category names.

Practice:
- Practice: a Fiori responsive table moves low-priority columns into a pop-in area when the table is
  narrow and keeps 2–3 key columns. Source: `sap-fiori` `references/components.md:184`.
- Practice: responsive tables right-align dates and times. Source: `sap-fiori`
  `references/patterns-and-states.md:254`.
- Practice: small text is 12 px, for secondary text; control text is 14 px (Quartz scale). Source:
  `frontend-design` `references/visual-alignment.md:117-127`.
- Practice: an icon-only button has an `aria-label` and a `Tooltip`; a `title` attribute is not a
  tooltip. Source: DS-B05, DS-A03, DS-N02; lesson L010.
- Practice: a description list group holds only `dt` and `dd` (WCAG 1.3.1). Source: lesson L239.

### Weak points

1. **Item 2 forces item 4.** At 1024 px the min-content widths are near the container: Kategori
   619/668, Log Aktivitas 642/668, Antrean Saya 675/718. About 9% wider text makes them scroll
   [Likely]. The pop-in must land in the same branch (user answer Q1: one branch).
2. **Rule against target.** The 12 px minimum is a DESIGN.md target, not a rule. This branch makes it
   binding for table text only, so the Typography table and the skill lines change (user answer Q5).
   Other text stays on the target.
3. **DS-G02 against DS-G03.** Hari Libur's identifier is a date. DS-G03 would move it right (user
   answer Q6: identifier stays left; DS-G03 gets the exception).
4. **Shared primitive.** Every change in `components/ui/table/` reaches the seven callers and the
   six table test files. The pin and settings fixes keep their behavior; only the text size changes
   every screen's density.
5. **Short scratch data.** The baseline proves only short text. QA needs long-text rows on the
   scratch DB (originals saved first in `/tmp/fiori-data-table/`).

### Business rules

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | From 768 px up, wherever a screen shows a `DataTable`, the table fits its container: no sideways scroll. Low-priority columns move into the pop-in line; other text wraps | DS-L08; user answers Q1, Q4, Q9–Q12 | `components/ui/table/`, each caller | implemented |
| BR2 | Low-priority (pop-in) columns per table: Tiket Saya: Jenis, Prioritas, Diperbarui. Antrean Saya: Pemohon, Prioritas, Diperbarui. Log Aktivitas: Aktivitas, Email. Kategori: Urutan. Hari Libur and Departemen: none (text wraps). Penugasan Tiket: unchanged | user answers Q9–Q12 | column files | implemented |
| BR3 | Table text is 12 px or more: header, cell, pop-in line, full-width row, scroll hint, selection toolbar, column settings, pagination, and sortable header. Header stays bold uppercase. Badges and pills keep their size | user answers Q2, Q3, Q7 | `components/ui/table/`, column files, `DESIGN.md` Typography | implemented |
| BR4 | Date and time columns align right with tabular figures, header included, through one column option of `DataTable`. Exception: a date that is the row identifier (Hari Libur "Tanggal") stays left (DS-G02) | DS-G03; user answer Q6 | `components/ui/table/`, column files, `DESIGN.md` DS-G03 | implemented |
| BR5 | Number columns align right, header included (DS-G03 as written) | DS-G03, DS-T02; audit D-14 | Kategori "Urutan" | implemented |
| BR6 | The column pin control shows its name in a `Tooltip` on hover and on keyboard focus; it has no `title` attribute | DS-B05, DS-A03, DS-N02 | `column-pin-control.tsx` | implemented |
| BR7 | "Kolom" shows a column as visible while it sits in the pop-in line. Unchecking it removes the column from the pop-in line; checking it again brings it back | CODE r1 F3 of #221 | `column-settings.tsx`, `data.tsx` | implemented |
| BR8 | Data, endpoints, permissions, order, URL state, and the list loading mode of every screen do not change | AGENTS.md → Open decisions; user brief | every caller | implemented |
| BR9 | A pop-in column has no pin control, and a saved pin on it is ignored. The other columns keep their pin control | user design answer D1 (2026-12-24) | `components/ui/table/` | implemented |

### Acceptance criteria

| ID | BR | Example (Given / When / Then) | Screen | Proof |
|---|---|---|---|---|
| AC1 | BR1, BR2 | Given Tiket Saya at 1024 px (container 718 px), when the table shows, then `scrollWidth` equals `clientWidth`, the header holds Tiket, Status, Target, and each row has a pop-in line "Jenis: … · Prioritas: … · Diperbarui: …" | `/ticket` | QA black box (CDP) |
| AC2 | BR1, BR2 | Given Antrean Saya tab "Perlu Ditutup" at 1024 px, when the table shows, then no sideways scroll, the header holds Tiket, Status, Target, Aksi, and the pop-in line holds Pemohon, Prioritas, Diperbarui | `/ticket/worklist` | QA black box |
| AC3 | BR1, BR2 | Given Log Aktivitas at 1024 px (container 668 px), when the table shows, then no sideways scroll, the header holds Waktu and Deskripsi, and the pop-in line holds Aktivitas and Email | `/activity-log` | QA black box |
| AC4 | BR1, BR2 | Given Kategori at 768 px, when the table shows, then no sideways scroll and "Urutan" shows in the pop-in line | `/category` | QA black box |
| AC5 | BR1 | Given Hari Libur at 768 and 1024 px (container 668 px; 681 px today), when the table shows, then no sideways scroll and no pop-in line: the date and name wrap | `/holiday` | QA black box |
| AC6 | BR1 | Negative: given a 100-character category name, a 120-character ticket title, a 60-character department, a 100-character holiday name, and a 300-character activity description with a 60-character email at 768 and 1024 px, when the rows show, then the text wraps and no table scrolls sideways | all touched | QA black box (long-text rows on scratch DB) |
| AC7 | BR1 | Negative: given a container wide enough for every column (1440 px, sidebar collapsed), when a table with pop-in columns shows, then every column is in the header and no pop-in line shows | `/ticket`, `/activity-log` | QA black box |
| AC8 | BR3 | Given any touched table at 1280 px, when the inspector runs, then no `small-text` WARN names an element inside the table except a badge or a pill; header and cell font size read 12 px | all touched | QA black box (inspector) + UI test (classes) |
| AC9 | BR3 | Given Kategori and Hari Libur, when the headers render, then no header span sets `text-[9px]` | `/category`, `/holiday` | UI test + grep |
| AC10 | BR4 | Given Tiket Saya, Antrean Saya, and Log Aktivitas, when the table shows, then "Target", "Diperbarui", and "Waktu" align right with `tabular-nums`, header included; a date in the pop-in line keeps `tabular-nums` | `/ticket`, `/ticket/worklist`, `/activity-log` | UI test + visual |
| AC11 | BR4 | Negative: given Hari Libur, when the table shows, then "Tanggal" stays left and bold as the identifier | `/holiday` | UI test |
| AC12 | BR5 | Given Kategori at 1280 px, when the table shows, then the "Urutan" header and its cells align right | `/category` | UI test |
| AC13 | BR6 | Given a table with pin controls (Log Aktivitas), when the pin button of "Waktu" gets hover or keyboard focus, then a `Tooltip` with "Atur pin Waktu" shows, and the button has no `title` attribute | `/activity-log` | UI test |
| AC14 | BR7 | Given Log Aktivitas at 1024 px with "Email" in the pop-in line, when the user opens "Kolom", then "Email" is checked; when the user unchecks it, then the pop-in line no longer shows "Email"; when checked again, it returns | `/activity-log` | UI test |
| AC15 | BR8 | Given page 2 of Tiket Saya, when the width changes from 1440 to 1024 px, then the URL keeps `page` and `take` and the same rows show | `/ticket` | QA black box |
| AC16 | BR9 | Given Log Aktivitas with a saved pin on "Email" (local storage from before), when the table shows at 1440 px, then "Email" has no pin control and is not pinned; "Waktu" keeps its pin control. Negative: at 1024 px "Email" sits in the pop-in line, not in a pinned header cell | `/activity-log` | UI test |

### Abuse cases

N/A: presentation only. No money, stock, posted document, permission, export, upload, or import.
Permission gating (`requirePermission`, `<Can>`, `allowed_actions`) stays as it is.

### Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | user brief; baseline measure; audit C-16, C-17, D-14 |
| C2 | Actors, permissions, scope | Clear | seven screens and their roles; no permission change |
| C3 | Scope and non-goals | Clear | user answers Q1, Q4, Q5, Q7 |
| C4 | Rules and examples | Clear | BR1–BR9, AC1–AC16 |
| C5 | Data, lifecycle, delete | N/A | no data change |
| C6 | States and transitions | N/A | no status change |
| C7 | UX flow and list mode | Clear | flows unchanged; list modes unchanged (BR8); `ui.md` deltas in `feature-design` |
| C8 | Edge, failure, abuse | Clear | AC6 (long text), AC7 (wide container), AC14 (settings during pop-in); abuse N/A |
| C9 | Integrations, background work | N/A | none |
| C10 | Non-functional, privacy | Clear | 12 px text (BR3), DS-B05 tooltip, WCAG 1.3.1 for the pop-in `dl` (L239) |
| C11 | Impact on modules and contract | Clear | seven callers (Codebase findings); no contract change |
| C12 | Terminology | Clear | screen names and column headers from each `ui.md` |
| C13 | Completion signal | Clear | AC1–AC16; inspector at 390, 768, 1280 px; CDP widths at 768, 1024, 1280, 1440 px |

### Clarifications

### Session 2026-12-24

- Q1 (split) → One branch for all four items; item 2 and item 4 ship together.
- Q2 (cell text) → 12 px (`text-xs`). A cell that already sets `text-sm` (identifier) keeps 14 px.
- Q3 (header) → 12 px, bold, uppercase kept. The 9 px header spans of Kategori and Hari Libur go.
- Q4 (below `lg`) → The pop-in also covers 768–1023 px. Phone cards for the settings lists stay
  a Known Deviation.
- Q5 (skill sync) → Change only the skill lines that this branch makes wrong (table typography in
  `frontend-ui`, and `frontend-design` when it repeats them). N9 stays a separate docs branch.
- Q6 (Hari Libur date) → The identifier date stays left (DS-G02 wins); DS-G03 records the exception.
- Q7 (badges) → Badges and pills keep their size; the app-wide 12 px target covers them.
- Q8 (GitHub tracking) → No. Only the draft PR into `dev`.
- Q9 (Tiket Saya) → Pop-in: Jenis, Prioritas, Diperbarui. Header: Tiket, Status, Target.
- Q10 (Antrean Saya) → Pop-in: Pemohon, Prioritas, Diperbarui. Header: Tiket, Status, Target, Aksi.
- Q11 (Log Aktivitas) → Pop-in: Email and Aktivitas. Header: Waktu, Deskripsi.
- Q12 (small tables) → Kategori: "Urutan" pops in. Hari Libur and Departemen: text wraps, no pop-in.
- Design D1 (pin vs pop-in) → A pop-in column has no pin control; core columns keep it; a saved pin on a pop-in column is ignored. Adds BR9 and AC16; AC13 now uses "Waktu".
- Execution D2 (2026-12-25, N3 measure) → Kategori row buttons stay on one line; the 100-character name wraps instead. Reason: with `flex-wrap`, one long name made every row 89 px at 1280 px (53 px before). Full-mode minimum stays under the 632 px threshold. Below 768 px the table may scroll (phone cards stay a Known Deviation, Q4).
- Execution D3 (2026-12-25, N3 measure) → Thresholds keep the provisional values, which are at or above the measured full-mode minimum; Tiket Saya moves from 871 to 900 for a rounding margin. Penugasan stays 835 and 1100.
- QA D4 (2026-12-25, QA black box) → Kategori and Log Aktivitas thresholds move from 632 and 654 to 700. Reason: at 768 and 1024 px their container is 668 px, so with D3 the tables stayed in full mode and AC3, AC4, AC14, and AC16 failed. With 700 they pop in at 768 and 1024 px and show every column from 1280 px (924 px container). D3 was asked without a check against the width ACs (L243).
- ASSUMPTION A1 → BR3 covers every text in `components/ui/table/`, also the pagination label,
  the column settings heading, the sortable header, and the selection toolbar. They are table
  text, not badges.
- ASSUMPTION A2 → The list loading mode of every screen stays as it is (BR8), so the
  per-screen list mode question of `AGENTS.md` → Open decisions does not apply.
- ASSUMPTION A3 → Column labels in title case ("Aktivitas", "Email") feed the pop-in line and
  "Kolom". The header CSS keeps them uppercase on screen.

### Ready

Ready: 2026-12-24, Mikael Aditya N (SA). BR9 and AC16 added from design answer D1 (user, 2026-12-24). Next: SA (`ui.md` requirements in `feature-design`).

## Design

Platform change: this section designs the shared `DataTable` and Log Aktivitas (no module docs
exist for it; audit D-20 stays open). The screen deltas of the other modules are in their `ui.md` →
"Fiori DataTable (2026-12-24)": [category](../modules/category/ui.md),
[holiday](../modules/holiday/ui.md), [department](../modules/department/ui.md),
[ticket](../modules/ticket/ui.md) (Tiket Saya), [ticket/work](../modules/ticket/work/ui.md)
(Antrean Saya). Penugasan Tiket keeps its design ([ticket/assignment ui.md](../modules/ticket/assignment/ui.md)
→ "Fiori benchmark (2026-12-24)"); only its date columns move to the shared option.

### Approach

One approach: extend the shared primitive and let each caller declare its columns. The pop-in
of #221 (`meta.popIn`, `popInThreshold`) already exists. This branch adds the 12 px text, one date
option, the pin `Tooltip`, the pin rule for pop-in columns, and the settings fix. Then each
caller marks its pop-in columns and passes its measured threshold. No new component, no new
prop on `DataTable`.

### DataTable primitive (`apps/web/src/components/ui/table/`)

| ID | Part | Design |
|---|---|---|
| G1 | Text (BR3) | Header cell `text-xs font-bold uppercase tracking-wider` (today `text-[10px] font-black`). Body cell, pop-in line, and full-width row `text-xs` (today `text-[11px]`). Scroll hint, selection toolbar ("Terpilih" and its count), column settings heading, pagination label, and `SortableHeader` `text-xs`. A cell that sets its own size (`text-sm` identifier) keeps it |
| G2 | Date option (BR4) | `ColumnMeta.date?: true`. The header content and the cell align right (as `align: "end"`), and the cell gets `tabular-nums`. In the pop-in line the value keeps `tabular-nums`. It does not change `white-space`: a caller that lets a date wrap keeps its own `getCellClassName` (the queue keeps `whitespace-normal`). A cell whose content is a flex row (date and target mark) adds `justify-end` to that row, because `text-right` does not move flex items. The identifier date of Hari Libur does not set it |
| G3 | Pin `Tooltip` (BR6) | `Tooltip` > `TooltipTrigger asChild` > `PopoverTrigger asChild` > `Button`, with `useTooltipFocusReturn` as the queue row menu does (`queue-rows.tsx:52-60`). Tooltip text: "Atur pin <label>"; for a pinned column "Atur pin <label> (pin kiri)" or "(pin kanan)", the state the `title` showed. The `aria-label` stays "Atur pin <label>". No `title` attribute. Focus return: on every popover close, `markFocusReturn` runs before the `isConnected` check. Pin and unpin remount the header cell, so the code that focuses the new trigger first marks that trigger element (a data attribute); the new instance treats a marked trigger as a focus return and keeps its tooltip closed. A pointer enter or a blur clears the mark |
| G4 | Pop-in columns and pins (BR9) | A column with `meta.popIn` is not pinnable: the grid renders no `ColumnPinControl` for it, and the pinning normalizer drops its id from the table state. The persistence effect (`data.tsx:312-319`) then writes the normalized pins, so a saved pin on a pop-in column leaves storage on the first load |
| G5 | "Kolom" during pop-in (BR7) | `ColumnSettings` reads the checked state from the user visibility (`columnVisibility`), not from the grid visibility that hides pop-in columns. A toggle writes the user visibility, as today; a hidden pop-in column leaves the pop-in line |
| G6 | Pop-in values and labels | The pop-in line shows a column only when its value is not empty (`data-table-grid.tsx:84-90`). Every pop-in column therefore gets an accessor (`accessorKey` or `accessorFn`) that returns a non-empty value: Tiket Saya Jenis, Prioritas ("Belum ditetapkan" when empty), Diperbarui; Antrean Saya Pemohon, Prioritas, Diperbarui; Log Aktivitas Aktivitas, Email; Kategori Urutan. A pop-in cell renders inline content: no `block` wrapper, because the value sits in an inline `dd`. The label comes from `meta.label` first (`data-table-grid.tsx:87`), so labels are title case (A3) |
| G7 | Thresholds (BR1) | Each caller passes `popInThreshold` per table and view. The value is at least the full-mode width of the table (every column in the header) with the long-text rows of AC6 and 12 px text, measured with CDP at the execution checkpoint. The Penugasan thresholds (835 and 1100 px, measured at 10 and 11 px text) are measured again at 12 px. The plan ledger records each measure, as `queue-rows.tsx:27-29` does |

### Per screen

| Screen | Header columns | Pop-in columns | Date columns (G2) | Wrap and other |
|---|---|---|---|---|
| Tiket Saya `/ticket` | Tiket, Status, Target | Jenis, Prioritas, Diperbarui | Target, Diperbarui | accessors on the three pop-in columns (G6); the Target flex row gets `justify-end` (G2) |
| Antrean Saya `/ticket/worklist` | Tiket, Status, Target, Aksi | Pemohon, Prioritas, Diperbarui (not on "Aktif") | Target, Diperbarui | accessors on the three pop-in columns (G6); Pemohon shows the department in brackets inside the pop-in line, like the queue (`queue-rows.tsx:91-96`); the Target flex row gets `justify-end` (G2) |
| Log Aktivitas `/activity-log` | Waktu, Deskripsi | Aktivitas, Email | Waktu | headers in title case with `meta.label` ("Waktu", "Aktivitas", "Email", "Deskripsi"); the header CSS keeps uppercase (A3); "Deskripsi" gets `whitespace-normal` so `line-clamp-2` wraps |
| Kategori `/category` | Kategori, Status, Aksi | Urutan | – | "Urutan" uses `align: "end"` on the column (header right, BR5) and an accessor; its cell drops `block text-right`; the name wraps (`whitespace-normal wrap-anywhere`); the row buttons stay on one line (D2); the 9 px header spans go; `meta.label` in title case ("Kategori", "Urutan", "Status", "Aksi") |
| Hari Libur `/holiday` | Tanggal, Nama, Aksi | – | – (identifier) | "Tanggal" and "Nama" wrap; the row buttons wrap; the 9 px header spans go; `meta.label` in title case ("Tanggal", "Nama", "Aksi") |
| Departemen `/department` | Departemen, Status, Aksi | – | – | text only; the name inherits the 12 px cell size (no column file change) |
| Penugasan Tiket `/ticket/assignment` | unchanged | unchanged | Dibuat, Target, Diperbarui | the local `dateColumnMeta` becomes `date: true` plus its `whitespace-normal` cell class; layout unchanged, text grows to 12 px (G1); thresholds measured again (G7) |

```wireframe
Log Aktivitas @primary | Bersihkan @muted
Cari deskripsi | Email | Aktivitas | Rentang tanggal
Kolom @muted
Waktu | Deskripsi
24 Des 2026, 10.00 WIB | Mengubah kategori Jaringan
Aktivitas: UPDATE · Email: dewi@uiaudit.local @muted
< 1 2 3 > @muted
```

### Docs and rules

- `docs/DESIGN.md` Typography: "Header tabel" `text-xs font-bold uppercase`; "Metadata tabel"
  `text-xs text-muted-foreground`; a new row "Sel tabel" `text-xs`. Front matter token
  `table-header` 12 px, weight 700. The "Data table" paragraph gets the same header class.
- `docs/DESIGN.md` DS-G03 and `docs/design.rules.json` DS-G03: dates and times align right with
  tabular figures in every table, through `meta.date`; a date that is the row identifier stays left
  (DS-G02). The "table that a change touches" clause goes.
- `docs/DESIGN.md` Known Deviations: remove the DS-G03 row and the DS-N02/DS-B05 pin `title` row.
  The DS-L08 row keeps phone cards and the other gaps, and says that tables pop in from 768 px.
- `docs/DESIGN.md` Fiori Visual Alignment → Minimum text size, column "Today": table text is 12 px;
  badges, pills, and other text below 12 px remain.
- Skill lines that this branch makes wrong (user answer Q5): `frontend-ui/SKILL.md:115`,
  `frontend-ui/references/data-table.md:140,146,156-157`, `frontend-ui/references/design-tokens.md:76`,
  `frontend-design/references/visual-alignment.md:121`, and the DS-G03 lines
  `frontend-design/SKILL.md:92` and `frontend-design/references/list-and-table.md:111`. The pop-in, `Sheet`, and L238–L240 skill sync stays N9.

### Density before and after

Before (measured 2026-12-24, sidebar open, scratch data) and the 12 px estimate (CSS injected in the
browser, same data, no pop-in yet). QA replaces the estimate with the measure of the built branch.

| Table | Row height before | Row height, 12 px estimate | min-content before → estimate |
|---|---|---|---|
| Kategori | 53 | 53 | 619 → 632 |
| Hari Libur | 53 | 53 | 681 → 681 |
| Departemen | 57 (64 at 768 px estimate) | 58 at 1280 px | 431 → 446 |
| Log Aktivitas | 46 | 49 | 642 → 654 |
| Tiket Saya | 99 at 1280 px | 105 at 1280 px | 842 → 871 |
| Antrean Saya "Aktif" | 90 at 1280 px | 90 at 1280 px | 675 → 708 |
| Antrean Saya "Perlu Ditutup" | – | 105 at 1280 px | – → 824 |
| Penugasan, Sudah Ditugaskan | 65 at 1280 px (pop-in) | measured in QA | thresholds 835 and 1100 px measured again (G7) |

The header row stays 45 px. The pop-in adds a line under each row while the container is narrow.

### SOP decisions

| Decision | Rule |
|---|---|
| Table text 12 px, header bold uppercase | BR3; DESIGN Typography; `visual-alignment.md` Minimum text size |
| One date option in `ColumnMeta` | DS-G03, BR4; reuse before write (AGENTS.md guideline 3) |
| Pin `Tooltip`, no `title` | DS-B05, DS-A03, DS-N02; L010 |
| Pop-in columns not pinnable | BR9 (D1) |
| Pop-in `dl` holds only `dt` and `dd` | L239; WCAG 1.3.1 |
| Pop-in from 768 px on screens that show a table there; phone cards stay a deviation | DS-L08; Q4 |
| List loading modes unchanged | AGENTS.md → Open decisions; BR8 |

## Change brief

The shared `DataTable` and its seven callers move to the Fiori benchmark. Input: `## Discovery`
(BR1–BR9, AC1–AC16) and `## Design` (G1–G7, per screen). Table text becomes 12 px; dates align
right through `meta.date`; the pin control gets a `Tooltip`; pop-in columns lose their pin
control; "Kolom" reads the user visibility; Tiket Saya, Antrean Saya, Log Aktivitas, and Kategori
gain pop-in columns with measured thresholds; Hari Libur wraps. `DESIGN.md`, `design.rules.json`,
and the table lines of `frontend-ui` and `frontend-design` follow. One `fe` track; no backend, no
`@ticketing/shared`, no permission key, so no contract lock (flow §6.2 step 1: no schema change).
Non-goals: `## Discovery` → Problem and impact.

## Per position

Hand-off order: SA → ARC → FE → ARC (records) → QA. `BE` is `n/a`: the change has no backend.

| Position | Holder | Tasks | Done when | Hand-off to |
|---|---|---|---|---|
| SA | Mikael Aditya N | T1–T3 | Ready stop passed (2026-12-24); `ui.md` deltas written | ARC (Mikael Aditya N) |
| ARC | Mikael Aditya N | T4–T5, T18–T19 | Start bundle approved, `self-review ARC` row, approved plan commit as hand-off SHA. Records: DESIGN.md, rules JSON, skill lines, `ui.md` status | FE (Mikael Aditya N); after T19: QA (Mikael Aditya N) |
| FE | Mikael Aditya N | T6–T17 | `fe` tasks in the ledger, affected tests and web type check green, security evidence file, track merged into `feature/fiori-data-table` | ARC (Mikael Aditya N) for records |
| QA | Mikael Aditya N | T20–T23 | CODE branch review `APPROVED`, QA report PASS, no open high or medium finding, sign-off | User (end stop) |

The full gate (`frontend-verify`) runs once on the final commit in `branch-finish` §2, in the QA
holder's session (flow §1 principle 8). It is not a task.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Rules | Verification | Depends |
|---|---|---|---|---|---|---|---|---|
| T1 | docs | SA | discovery | this plan → `## Discovery` | `feature-discovery` | – | Ready stop recorded 2026-12-24 | – |
| T2 | docs | SA | self-review | this plan → `## Design` → Per screen; the five `ui.md` sections "Fiori DataTable (2026-12-24)" | `feature-design` | – | Ledger row `self-review SA`: every BR has an AC; rejecting rules have a negative AC (AC5, AC6, AC7, AC11, AC16); every `Elements` row names its data and AC | T1 |
| T3 | docs | SA | hand-off | – | none (hand-off) | – | Design commit; next ARC (Mikael Aditya N). SA stops | T2 |
| T4 | docs | ARC | self-review | – | `feature-plan` | – | Ledger row `self-review ARC` before the start bundle: `feature-plan` checklist; every BR and AC maps to a task Verification | T3 |
| T5 | docs | ARC | hand-off | – | none (hand-off) | – | Approved plan commit = hand-off SHA = fork SHA; next FE (Mikael Aditya N). ARC stops until T17 | T4 |
| T6 | fe | FE | ui | `apps/web/src/components/ui/table/{data,data-table-grid,column-settings,data-table-pagination,sortable}.tsx`, `apps/web/src/test/components/table/data-table-grid.test.tsx` | `frontend-ui`, `frontend-testing` | BR3, G1, A1 | `data-table-grid.test.tsx`: the header cell carries `text-xs` and `font-bold` and not `text-[10px]`; a body cell and the pop-in cell carry `text-xs` (AC8, fails first). `rg -n -e "text-\[9px\]" -e "text-\[10px\]" -e "text-\[11px\]" apps/web/src/components/ui/table` finds nothing. `bun run --cwd apps/web test:ui src/test/components/table`; `bun run --cwd apps/web typecheck` | T5 |
| T7 | fe | FE | ui | `apps/web/src/components/ui/table/data-table-grid.tsx` (`ColumnMeta.date`), `apps/web/src/features/ticket/components/queue/queue-rows.tsx` (`dateColumnMeta` → `date: true` plus its `whitespace-normal` cell class), `apps/web/src/test/components/table/data-table-pop-in.test.tsx` | `frontend-ui`, `frontend-testing` | DS-G03, BR4, G2 | `data-table-pop-in.test.tsx`: a `date: true` column puts `justify-end` on its header content and `text-right` plus `tabular-nums` on its cells; in pop-in mode its value keeps `tabular-nums` (AC10, fails first). `bun run --cwd apps/web test:ui src/test/components/table src/test/ticket/ticket-queue.test.tsx` stays green (Penugasan unchanged); `bun run --cwd apps/web typecheck` | T6 |
| T8 | fe | FE | ui | `apps/web/src/components/ui/table/column-pin-control.tsx`, `apps/web/src/test/components/table/data-table-grid.test.tsx` | `frontend-ui`, `frontend-testing` | DS-B05, DS-A03, DS-N02, L010, BR6, G3 | `data-table-grid.test.tsx`: focusing "Atur pin Kode" shows a `Tooltip` "Atur pin Kode"; after "Pin kiri" it reads "Atur pin Kode (pin kiri)"; the trigger has no `title` attribute (AC13); after "Pin kiri" and after Escape the focus is back on the trigger and no tooltip is open (G3). Each fails first. The focus-return cases (`:262-269`) stay green. `bun run --cwd apps/web test:ui src/test/components/table`; `bun run --cwd apps/web typecheck` | T7 |
| T9 | fe | FE | ui | `apps/web/src/components/ui/table/{data,data-table-grid}.tsx`, `apps/web/src/components/ui/table/column-pinning.ts` (only when the normalizer moves there), `apps/web/src/test/components/table/data-table-pop-in.test.tsx`, `apps/web/src/test/components/table/column-pinning.test.ts` (when the normalizer changes) | `frontend-ui`, `frontend-testing` | BR9, G4 (N1) | `data-table-pop-in.test.tsx`: a `popIn` column renders no "Atur pin" button at any width; a saved pin on it (persisted `pinning` in local storage) leaves it unpinned (`data-pin-side` absent), the stored pins no longer hold its id after the first render, and a core column keeps its pin control (AC16, fails first). `bun run --cwd apps/web test:ui src/test/components/table`; `bun run --cwd apps/web test:logic src/test/components/table`; `bun run --cwd apps/web typecheck` | T8 |
| T10 | fe | FE | ui | `apps/web/src/components/ui/table/{data,column-settings}.tsx`, `apps/web/src/test/components/table/column-settings.test.tsx` | `frontend-ui`, `frontend-testing` | BR7, G5 | `column-settings.test.tsx`: in pop-in mode the checkbox of a pop-in column is checked; unchecking removes its pair from the pop-in line; checking brings it back (AC14, fails first). `bun run --cwd apps/web test:ui src/test/components/table`; `bun run --cwd apps/web typecheck` | T9 |
| T11 | fe | FE | ui | `apps/web/src/features/{category,holiday}/components/table/columns.tsx`, `apps/web/src/features/category/components/index.tsx` (`popInThreshold`), `apps/web/src/test/category/category-page.test.tsx`, `apps/web/src/test/holiday/holiday-page.test.tsx` | `frontend-ui`, `frontend-testing` | DS-G02, DS-G03, FU09, BR1, BR2, BR3, BR5 (N2) | `category-page.test.tsx`: no header holds a `text-[9px]` element (AC9); "Urutan" header content and cells align right (AC12); with a stubbed narrow container "Urutan" sits in the pop-in line as "Urutan: <n>" on one line and has no pin control (AC4); the name cell carries `whitespace-normal` (AC6). `holiday-page.test.tsx`: no `text-[9px]` header element (AC9); "Tanggal" cells are not right aligned (AC11); "Tanggal" and "Nama" cells carry `whitespace-normal` (AC5). Each fails first. Existing lines adapt (N8): `category-page.test.tsx:67-70` indexes data rows without `tr[data-pop-in-row]`; `holiday-page.test.tsx:154` reads "Atur pin Nama". `department-columns-gaps.test.tsx` runs unchanged as regression. `bun run --cwd apps/web test:ui src/test/category src/test/holiday src/test/department`; `bun run --cwd apps/web typecheck` | T10 |
| T12 | fe | FE | ui | `apps/web/src/features/activity-log/components/table/columns.tsx`, `apps/web/src/features/activity-log/components/index.tsx` (`popInThreshold`), `apps/web/src/test/activity-log/activity-log-page.test.tsx` | `frontend-ui`, `frontend-testing` | DS-G03, FU09, BR1, BR2, BR4, A3 (N2) | `activity-log-page.test.tsx`: with a stubbed narrow container the header holds "Waktu" and "Deskripsi" and the pop-in line holds "Aktivitas" and "Email" (AC3); "Waktu" aligns right with `tabular-nums` (AC10); "Deskripsi" carries `whitespace-normal` (AC6); with a wide container every column shows (AC7). Each fails first. `bun run --cwd apps/web test:ui src/test/activity-log`; `bun run --cwd apps/web typecheck` | T11 |
| T13 | fe | FE | ui | `apps/web/src/features/ticket/components/table/columns.tsx`, `apps/web/src/features/ticket/components/index.tsx` (`popInThreshold`), `apps/web/src/test/ticket/ticket-list.test.tsx`, `apps/web/src/test/ticket/gaps/ticket-list-target-gaps.test.tsx`, `apps/web/src/test/ticket/work/work-lists.test.tsx` (renders `TicketList`) | `frontend-ui`, `frontend-testing` | DS-G03, BR1, BR2, BR4, G6 (N2) | `ticket-list.test.tsx`: with a stubbed narrow container the header holds Tiket, Status, Target and the pop-in line holds "Jenis", "Prioritas" ("Belum ditetapkan" when empty), "Diperbarui" (AC1); "Target" and "Diperbarui" align right with `tabular-nums`, and the Target flex row carries `justify-end` (AC10). Each fails first. Existing lines adapt (N8): `ticket-list.test.tsx:56` ("Belum ditetapkan") and `ticket-list-target-gaps.test.tsx:41` ("Tinggi") match the value inside the pop-in `dd` or stub a wide container; `work-lists.test.tsx:48-53` indexes data rows without `tr[data-pop-in-row]`. `bun run --cwd apps/web test:ui src/test/ticket/ticket-list.test.tsx src/test/ticket/gaps src/test/ticket/work/work-lists.test.tsx`; `bun run --cwd apps/web typecheck` | T12 |
| T14 | fe | FE | ui | `apps/web/src/features/ticket/work/components/worklist/worklist-rows.tsx`, `apps/web/src/test/ticket/work/worklist.test.tsx` | `frontend-ui`, `frontend-testing` | DS-G03, L239, BR1, BR2, BR4, G6 (N2) | `worklist.test.tsx`: tab "Perlu Ditutup" with a stubbed narrow container: the header holds Tiket, Status, Target, Aksi; the pop-in line holds "Pemohon" (department in brackets), "Prioritas", "Diperbarui" (AC2); "Target" and "Diperbarui" align right with `tabular-nums`, and the Target flex row carries `justify-end` (AC10); every `dl > div` has only `DT` and `DD` children. Each fails first. Existing lines adapt (N8): the full-width header arrays and row indexes of `worklist.test.tsx:54-116` stub a wide container or skip `tr[data-pop-in-row]`. `bun run --cwd apps/web test:ui src/test/ticket/work`; `bun run --cwd apps/web typecheck` | T13 |
| T15 | fe | FE | ui | the `popInThreshold` constants of `features/category/components/index.tsx`, `features/activity-log/components/index.tsx`, `features/ticket/components/index.tsx`, `features/ticket/work/components/worklist/worklist-rows.tsx`, `features/ticket/components/queue/queue-rows.tsx`; wrap classes in the T11–T14 column files when the measure needs them; `apps/web/src/test/ticket/ticket-queue.test.tsx` (its `resize(950)` and `resize(1134)` stubs at `:421-462`) and any T11–T14 test whose wide stub a new threshold crosses | `frontend-ui`, `frontend-testing` | BR1, G7 (N3) | Orchestrator CDP measure after T6–T14 (N3) gives each threshold; the worker sets them. Then `scrollWidth` equals `clientWidth` at 768, 1024, 1280, 1440 px with the long-text rows (AC1–AC7). `bun run --cwd apps/web test:ui src/test/category src/test/holiday src/test/department src/test/activity-log src/test/ticket`; `bun run --cwd apps/web typecheck`. Skip with a ledger row when the measure already passes. The Penugasan thresholds move only when the 12 px measure needs it | T14 |
| T16 | fe | FE | self-review | `docs/reviews/2026-12-24-fiori-data-table-fe-security.md` | `frontend-security-review` | – | Affected tests and `bun run --cwd apps/web typecheck` green; `bun scripts/check-parity.ts --strict` (no new feature folder); security evidence file; ledger row `self-review FE`. No full gate here | T15 |
| T17 | fe | FE | hand-off | – | none (hand-off) | – | CODE track review (`agy:gemini-4-neon-high`) `APPROVED`; track branch merged into `feature/fiori-data-table` with `git merge --no-ff` (O7); next ARC (Mikael Aditya N). FE stops | T16 |
| T18 | docs | ARC | docs | `docs/DESIGN.md` (Typography and front matter `table-header`, Data table paragraph, DS-G03, Fiori Visual Alignment → Minimum text size, Known Deviations), `docs/design.rules.json` (DS-G03), `.agents/skills/frontend-ui/SKILL.md:115`, `.agents/skills/frontend-ui/references/data-table.md:140-157`, `.agents/skills/frontend-ui/references/design-tokens.md:76`, `.agents/skills/frontend-design/references/visual-alignment.md:121`, `.agents/skills/frontend-design/SKILL.md:92`, `.agents/skills/frontend-design/references/list-and-table.md:111`, the five `ui.md` sections (status `implemented`) | `module-documentation`, `frontend-design` | BR3, BR4, Q5, L126 (N4) | `bun run check:workflow`; `bun -e 'JSON.parse(await Bun.file("docs/design.rules.json").text())'`; `rg -n -e "text-\[9px\] uppercase" -e "text-\[9px\] font-black uppercase" -e "text-\[9px\] text-muted" docs/DESIGN.md .agents/skills/frontend-ui` finds no table line; `rg -n "planned \(" docs/modules/category/ui.md docs/modules/holiday/ui.md docs/modules/department/ui.md docs/modules/ticket/ui.md docs/modules/ticket/work/ui.md` shows no item of this plan; committed before the CODE branch review | T17 |
| T19 | docs | ARC | hand-off | – | none (hand-off) | – | Records commit; next QA (Mikael Aditya N). ARC stops | T18 |
| T20 | qa | QA | black box | `docs/qa/2026-12-24-fiori-data-table.md` → Black box; evidence in `.design-board/fiori-data-table-qa/` | `frontend-testing` | – | One BB case per AC1–AC16. The `sap-fiori` inspector with minted sessions on `ticketing_uiaudit` at 390, 768, 1280 px on the seven screens; CDP width measure at 768, 1024, 1280, 1440 px with the long-text rows (N3); density before and after (N5); every row PASS | T19 |
| T21 | qa | QA | white box | `docs/qa/2026-12-24-fiori-data-table.md` → White box, Security review | `frontend-security-review`, `frontend-code-review` | – | One WB row per BR1–BR9 with `path:line` and its test; security evidence file PASS; CODE branch review `APPROVED` | T19 |
| T22 | qa | QA | self-review | – | none (QA checklist: docs/qa/README.md) | – | Ledger row `self-review QA`; QA final review round `APPROVED` (`.agents/prompt-review.md` → Team mode) | T20, T21 |
| T23 | qa | QA | hand-off | `docs/qa/2026-12-24-fiori-data-table.md` → Sign-off | none (hand-off) | – | QA sign-off, then `branch-finish`, end stop to the user. QA stops | T22 |

Notes:
- N1 (pins, BR9): a column with `meta.popIn` returns false from its pin capability in the grid,
  and the normalizer drops its id before the table state. The persistence effect (`data.tsx:312-319`)
  then writes the normalized pins, so a saved pin on a pop-in column leaves storage on the first
  load (G4). The queue keeps `showPinControls={false}`.
- N2 (column files): pop-in columns get an accessor that returns the shown text (G6) and a title-case
  `meta.label`. A string header with literal uppercase ("WAKTU") becomes title case; the header CSS
  uppercases it. Antrean Saya's Pemohon cell reuses the queue pattern for the department inside a
  `dl` (`queue-rows.tsx:91-96`). Until T15, each caller passes a provisional threshold from the
  12 px estimate (`## Design` → Density); tests stub the container width.
- N3 (measure, BR1): after T6–T14 the worker stops with `Outcome: checkpoint`. The orchestrator
  saves the original values in `/tmp/fiori-data-table/scratch-orig/`, then writes long-text rows on
  `ticketing_uiaudit`: a 100-character category name, a 120-character ticket title, a
  60-character department display name, a 100-character holiday name, and a 300-character activity
  description with a 60-character email. It runs the web app from the `fe` worktree and measures each table's
  full-mode width (every column in the header) with CDP. Each threshold is at least that width. The
  ledger records each measure. The QA black box reuses these rows, and the original values come back
  after T20.
- N4 (records): DESIGN Change Process items 2 and 4. Only the table lines that this branch makes
  wrong change in the skills (user answer Q5). The pop-in, `Sheet`, and L238–L240 skill sync stays
  N9 of #221. The skill edits get the CODE branch review by AGY (another model family, flow §2.0).
- N5 (density): QA measures row height, header height, and min-content per table at 768, 1024,
  1280 px on the built branch and reports them beside `## Design` → Density before and after, with
  screenshots.
- N6 (worker scope): the `Files` cell is the minimum list. A task may also edit another file under
  `apps/web/src/` when its BR and note clearly cover it; the worker report names it and the CODE
  review checks it.
- N8 (existing tests under pop-in): `stubFormObservers()` gives jsdom a container width of 0, and
  `data.tsx:137` starts in pop-in mode, so a caller with `popInThreshold` renders a
  `tr[data-pop-in-row]` after each data row. An existing test that reads full headers stubs a wide
  container through `ResizeObserver` (as `ticket-queue.test.tsx` does); a test that indexes data
  rows skips the pop-in rows. Before each task commit, the worker runs every test file that renders
  the changed component (L074), not only the listed ones.
- N7 (dispatches, orchestrator O6): dispatch 1 runs T6–T14 and ends with `Outcome: checkpoint`
  for the N3 measure. Dispatch 2 runs T15 and T16.

## Ownership

| Track | Owner | Worktree / branch | May write | Must not write |
|---|---|---|---|---|
| fe | FE holder, executor codex:gpt-6.2-sol | `/Users/mandalika/orca/workspaces/ticketing/fiori-data-table-fe` / `feature/fiori-data-table-fe` | `apps/web/src/` (`components/`, `features/`, `test/`), the security evidence file `docs/reviews/2026-12-24-fiori-data-table-fe-security.md` | `apps/api/`, `packages/`, `docs/` except that file, `.agents/` |
| docs | ARC (this session) | `feature/fiori-data-table`, after the track merges | the files of T18, this plan's ledger, review records | `apps/*/src/`, `packages/`, `.agents/skills/` except the T18 lines |
| qa | QA (the holder's session) | `feature/fiori-data-table`, after the records commit | `docs/qa/2026-12-24-fiori-data-table.md`, its review records, this plan's ledger | `apps/`, `packages/`, `docs/modules/` |

## Execution Context

- Plan approved: user, 2026-12-25 (start bundle: design and plan, DESIGN r2 and PLAN r2 APPROVED)
- Execution mode: 1 (Full execution; user, 2026-12-25)
- Transport: `cli` (this session is not an Orca terminal)
- Orchestrator: claude:opus-5-5 (this session)
- Doc author: claude:opus-5-5 (this session), for SA and ARC = Mikael Aditya N
- Doc reviewer: agy:gemini-4-neon-high (effort high in the model id, L231), `--mode plan --sandbox`, background, timeout 2400000 ms (L232)
- Main executor (the only track, `fe`): codex:gpt-6.2-sol, effort medium (`-c model_reasoning_effort=medium`), user brief 2026-12-24. Launched only with `env CODEX_HOME=/Users/mandalika/.codex` (the Pro/Max login), never the Orca `CODEX_HOME` (L218)
- Parallel executors: `be = none` (no backend track); `fe` = the Main executor
- Worker permission flag: `--dangerously-bypass-approvals-and-sandbox`, approved by the user 2026-12-25 for the track worktree `/Users/mandalika/orca/workspaces/ticketing/fiori-data-table-fe` only (L092). The worker spec limits writes to the `fe` ownership row
- Code reviewer: agy:gemini-4-neon-high, `--mode plan --sandbox`. Slices split by author family: Codex-written files go to AGY; files this session writes (records, skill lines) go to AGY too (not Claude)
- Review cap: 3
- Finish: push + draft PR into `dev` + CI check; mark ready at `Ready for PR`, then read `ci-ok` (L170). The user merges
- GitHub tracking: no
- Team mode: team
- Positions: SA=Mikael Aditya N; ARC=Mikael Aditya N; BE=n/a; FE=Mikael Aditya N; QA=Mikael Aditya N
- QA report: `docs/qa/2026-12-24-fiori-data-table.md` (AC1–AC16 of `## Discovery`)
- Contract SHA: n/a (no schema, contract, or permission change)
- Fork SHA: the approval commit `docs(plan): fiori-data-table approved` (worktree `/Users/mandalika/orca/workspaces/ticketing/fiori-data-table-fe`, branch `feature/fiori-data-table-fe`)
- Base commit: 4c3717e7 (`origin/dev`)
- Environment per track: `fe` runs Vitest and `tsc` only: no database, no `REDIS_DB`, no server. Orchestrator measure (N3) and QA browser check: scratch database `ticketing_uiaudit`, Redis port 6390 DB 13 (`/tmp/ui-audit/env.sh`), API from this worktree (its `apps/api/.env` points at `ticketing_uiaudit`), web from the branch under test

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| self-review SA | T2 | claude:opus-5-5 (Mikael Aditya N) | 4c3717e7 → 40e29e97 | – | – | `feature-discovery/references/coverage.md` §2 and §4: every BR1–BR9 has an AC; negative ACs AC5, AC6, AC7, AC11, AC16; every `ui.md` Elements row names its data and AC |
| self-review ARC | T4 | claude:opus-5-5 (Mikael Aditya N) | 40e29e97 → c5690c50 | – | – | `feature-plan` checklist; groups SA → ARC → FE → ARC → QA end with self-review and hand-off; BR1–BR9 and AC1–AC16 map to T6–T15 and T20–T21; one owner per path; `dateColumnMeta` has no hit in `.agents/` or `docs/` outside review records |
| review-DESIGN | r1 | agy:gemini-4-neon-high | 40e29e97 | `agy --mode plan --sandbox` | REVISE, 40e29e97, 6 medium + 3 low open | [design r1](../reviews/2026-12-24-fiori-data-table-design-r1.md) |
| task | design r1 fix | claude:opus-5-5 (SA, ARC) | c5690c50 → d2dc81b0 | – | – | F1–F9 fixed |
| review-DESIGN | r2 | agy:gemini-4-neon-high | d2dc81b0 | `agy --mode plan --sandbox` (delta c5690c50..d2dc81b0) | APPROVED, d2dc81b0, 1 low open | [design r2](../reviews/2026-12-24-fiori-data-table-design-r2.md) |
| review-PLAN | r1 | agy:gemini-4-neon-high | d2dc81b0 | `agy --mode plan --sandbox` | REVISE, d2dc81b0, 1 high + 4 medium + 2 low open | [plan r1](../reviews/2026-12-24-fiori-data-table-plan-r1.md) |
| task | plan r1 fix | claude:opus-5-5 (ARC) | d2dc81b0 → next commit | – | – | PLAN r1 F1–F7 and DESIGN r2 F1 fixed; N8 added |
| review-PLAN | r2 | agy:gemini-4-neon-high | 8a74d2ec | `agy --mode plan --sandbox` (delta d2dc81b0..8a74d2ec) | APPROVED, 8a74d2ec, 1 low open (fixed next commit) | [plan r2](../reviews/2026-12-24-fiori-data-table-plan-r2.md) |
| launch | O3 readiness | orchestrator (claude:opus-5-5) | 66d1af0d | `bun run --cwd apps/web gate` (NODE_OPTIONS 8192); `bun run --cwd apps/web test:ui` on table, category, holiday, department, activity-log, ticket | 0; 0 | Baseline in the fe worktree: gate 116 files / 857 tests, UI 520 tests (`/tmp/fiori-data-table/fe/baseline-*.log`). Codex 0.179.0 `gpt-6.2-sol` with the Pro/Max home passed the `transports.md` §4 worker probe 2026-12-24; same CLI and account, no new probe. `apps/api/.env` removed from the fe worktree before the bypass launch (`transports.md` Codex row) |
| launch | T6–T14 (dispatch 1) | codex:gpt-6.2-sol (medium, Pro/Max home) | 66d1af0d → 96101725 | `env -u DATABASE_URL -u REDIS_HOST -u REDIS_PORT -u REDIS_DB CODEX_HOME=/Users/mandalika/.codex codex exec --dangerously-bypass-approvals-and-sandbox -C <fe wt> -m gpt-6.2-sol -c model_reasoning_effort=medium -o /tmp/fiori-data-table/fe/out-1.txt - < /tmp/fiori-data-table/fe/spec-1.txt` | 0; Outcome: checkpoint (T14, N3) | Report `/tmp/fiori-data-table/fe/out-1.txt`. N6 files: `test/components/table/table-container.fixture.ts` (T11, shared `ResizeObserver` stub), `test/ticket/gaps/work-gaps.test.tsx` (T14, Riwayat regression on a wide table) |
| task | T6 | codex:gpt-6.2-sol | 66d1af0d → 6bf9b845 | `test:ui src/test/components/table`; callers; `typecheck`; `rg` 9/10/11 px | 1 → 0; 0; 0; 1 (no match) | RED: header lacks `text-xs`/`font-bold`; GREEN 51 UI tests (`/tmp/fiori-data-table/fe/T6-*.log`). no lesson |
| task | T7 | codex:gpt-6.2-sol | 6bf9b845 → 7e36bf9a | `test:ui src/test/components/table src/test/ticket/ticket-queue.test.tsx`; callers; `typecheck` | 1 → 0; 0; 0 | RED: pop-in date without `tabular-nums`; GREEN 82. A first run caught a Penugasan date class regression, fixed before commit. no lesson |
| task | T8 | codex:gpt-6.2-sol | 7e36bf9a → df31cb30 | `test:ui src/test/components/table`; callers; `typecheck` | 1 → 0; 0; 0 | RED: two focus cases found no Tooltip; GREEN 53 (AC13, G3). no lesson |
| task | T9 | codex:gpt-6.2-sol | df31cb30 → 699f4054 | `test:ui` and `test:logic src/test/components/table`; callers; `typecheck` | 1 → 0; 0; 0; 0 | RED: storage kept the pop-in pin; GREEN UI 54, logic 37 (AC16). `column-pinning.test.ts` N/A: the normalizer gets filtered ids. no lesson |
| task | T10 | codex:gpt-6.2-sol | 699f4054 → e750ce3f | `test:ui src/test/components/table`; callers; `typecheck` | 1 → 0; 0; 0 | RED: pop-in column checkbox `false`; GREEN 55 (AC14). no lesson |
| task | T11 | codex:gpt-6.2-sol | e750ce3f → 67ce9dac | `test:ui src/test/category src/test/holiday src/test/department`; `typecheck` | 1 → 0; 0 | RED: 5 cases (9 px header, align, pop-in, wrap); GREEN 64 (AC4, AC5, AC6, AC9, AC11, AC12). no lesson |
| task | T12 | codex:gpt-6.2-sol | 67ce9dac → 1bb54f23 | `test:ui src/test/activity-log`; `typecheck` | 1 → 0; 0 | RED: 4 cases; GREEN 14 (AC3, AC6, AC7, AC10). no lesson |
| task | T13 | codex:gpt-6.2-sol | 1bb54f23 → adb6bc66 | `test:ui src/test/ticket/ticket-list.test.tsx src/test/ticket/gaps src/test/ticket/work/work-lists.test.tsx`; `typecheck` | 1 → 0; 0 | RED: 2 cases; GREEN 37 (AC1, AC10). no lesson |
| task | T14 | codex:gpt-6.2-sol | adb6bc66 → 96101725 | `test:ui src/test/ticket/work`; `test:ui src/test/ticket/gaps/work-gaps.test.tsx`; `typecheck` | 1 → 0; 0; 0 | RED: 2 cases; GREEN 98 + 4 (AC2, AC10, L239). no lesson |
| verify | dispatch 1 | orchestrator (claude:opus-5-5) | 96101725 | `test:ui` table, category, holiday, department, activity-log, ticket; `test:logic src/test/components/table`; `typecheck` (8192) | 0; 0; 0 | UI 538 (baseline 520), logic 37; diff only under `apps/web/src/` |
| measure | N3 | orchestrator (claude:opus-5-5) | 96101725 | `tools/run-minw.sh` at 1600 px; `tools/run-measure.sh` at 768/1024/1280/1440 (`/tmp/fiori-data-table/n3/`) | 0 | Long-text rows on `ticketing_uiaudit` (originals and `restore.sql` in `/tmp/fiori-data-table/scratch-orig/`); activity description 255 chars, the column maximum (`logging_activities.description` VarChar(255); AC6 says 300). Full-mode minimum: Kategori 472, Hari Libur 371, Departemen 446, Log Aktivitas 467, Tiket Saya 871, Antrean Aktif 656, Perlu Ditutup 772, Penugasan 702 / 946. No sideways scroll on any table at 768–1440 px with provisional thresholds. Kategori rows 89 px at 1280 px (row buttons wrap) → user D2; thresholds → user D3 |
| launch | T15–T16 (dispatch 2) | codex:gpt-6.2-sol (medium, Pro/Max home) | 96101725 → 582507ad | same command as dispatch 1 with `/tmp/fiori-data-table/fe/spec-2.txt` and `-o /tmp/fiori-data-table/fe/out-2.txt` | 0; Outcome: checkpoint (T16 security row) | Report `/tmp/fiori-data-table/fe/out-2.txt`; spec carries D2 and D3 |
| task | T15 | codex:gpt-6.2-sol | 96101725 → 6b283030 | `test:ui` category, holiday, department, activity-log, ticket; `test:ui src/test/components/table`; `typecheck` | 1 → 0; 0; 0 | RED: Kategori button row kept `flex-wrap`; GREEN 484 + 55. Tiket Saya threshold 900 (D3); measure comments on each threshold; Kategori buttons `whitespace-nowrap` (D2). no lesson |
| self-review FE | T16 | codex:gpt-6.2-sol | 6b283030 → 582507ad | `frontend-security-review` on `git diff 66d1af0d..6b283030 -- apps/web`; `bun scripts/check-parity.ts --strict` | 0; 0 | [fe security](../reviews/2026-12-24-fiori-data-table-fe-security.md): FE-01 medium FS11 (activity-log email filter in URL), FE-02 low FF08 (cleanup without a separate confirm); both present at 4c3717e7, outside the diff |
| security | T16 continuation | codex:gpt-6.2-sol | 582507ad → 0b207495 | `/tmp/fiori-data-table/fe/spec-3.txt` | 0; Outcome: succeeded | Orchestrator dispositions: FE-01 and FE-02 deferred to follow-ups (pre-existing; FE-01 needs an API change, BR8; FE-02 is a new dialog flow). `Status: PASS` |
| verify | dispatch 2 | orchestrator (claude:opus-5-5) | 0b207495 | `test:ui` table, category, holiday, department, activity-log, ticket; `typecheck` (8192) | 0; 0 | UI 539 |
| measure | N3 after T15 | orchestrator (claude:opus-5-5) | 0b207495 | `tools/run-minw.sh` 1600 px; `tools/run-measure.sh` 768/1024/1280/1440 (`/tmp/fiori-data-table/n3/*-t15.txt`) | 0 | No sideways scroll on any table at 768–1440 px. Kategori full-mode minimum 557 px (under 632); Kategori rows 54 px at 1280 px (89 before D2) |
| review-CODE | track fe r1 | agy:gemini-4-neon-high | 0b207495 | `agy --mode plan --sandbox`, three slices in parallel (`/tmp/fiori-data-table/review/run-review.sh`) | S1 REVISE (1 medium, 1 low); S2 APPROVED (1 low); S3 APPROVED (1 low) | [code track r1](../reviews/2026-12-24-fiori-data-table-code-track-r1.md); all four accepted |
| launch | CODE r1 fix | codex:gpt-6.2-sol (medium, Pro/Max home) | 0b207495 → 211f534a | same command with `/tmp/fiori-data-table/fe/spec-4.txt` and `-o /tmp/fiori-data-table/fe/out-4.txt` | 0; Outcome: succeeded | Report `/tmp/fiori-data-table/fe/out-4.txt` |
| task | CODE r1 fix S1-F1 S1-F2 | codex:gpt-6.2-sol | 0b207495 → 8b392667 | `test:ui src/test/components/table/data-table-grid.test.tsx` | 1 → 0 | RED: reorder tests fail without the remount mark; outside-dismissal test fails before the fix; GREEN 28. Lessons L241, L242 |
| task | CODE r1 fix S2-F1 | codex:gpt-6.2-sol | 8b392667 → b79d56fc | `test:ui` table, category, ticket | 0 | Kategori comment cites 557 px. no lesson |
| task | CODE r1 fix S3-F1 | codex:gpt-6.2-sol | b79d56fc → 211f534a | `test:ui` table, category, ticket; consumers; `typecheck` | 0; 0; 0 | Shared `features/ticket/components/requester-cell.tsx`; queue and worklist tests unchanged. no lesson |
| verify | CODE r1 fix | orchestrator (claude:opus-5-5) | 211f534a | `test:ui` table, category, holiday, department, activity-log, ticket; `typecheck` (8192) | 0; 0 | UI 544 |
| review-CODE | track fe r2 | agy:gemini-4-neon-high | 211f534a | `agy --mode plan --sandbox` (delta 0b207495..211f534a) | APPROVED, 211f534a, 0 open | [code track r2](../reviews/2026-12-24-fiori-data-table-code-track-r2.md) |
| hand-off | T17 | orchestrator (claude:opus-5-5, FE → ARC, Mikael Aditya N) | 211f534a → 9197e31f | `git merge --no-ff feature/fiori-data-table-fe` (default subject) | 0 | Track fe merged after CODE track r2 APPROVED; next ARC (Mikael Aditya N) for T18 |
| task | T18 | claude:opus-5-5 (ARC) | 9197e31f → next commit | `bun run check:workflow`; `bun -e` JSON parse of `docs/design.rules.json`; `rg` 9 px table lines in `docs/DESIGN.md` and `frontend-ui`; `rg "planned ("` in the five `ui.md` | 0; 0; only badge and pill lines (not table lines, Q7); none | DESIGN.md Typography, front matter `table-header` 12 px, Data table paragraph, DS-G03, Minimum text size, Known Deviations (DS-G03 and pin `title` rows removed, DS-L08 row updated); rules JSON DS-G03; skill lines of T18; five `ui.md` sections and BR1–BR9 status `implemented`. no lesson |
| hand-off | T19 | claude:opus-5-5 (ARC → QA, Mikael Aditya N) | b29a44fa | – | – | Records commit b29a44fa; next QA (Mikael Aditya N) |
| verify | O7 baseline | orchestrator (claude:opus-5-5, QA) | b29a44fa | `apps/web check` (8192); `test:logic`; `test:ui`; route tree status; `verify-greps.ts --include-ui`; `check-parity.ts --strict`; `check:security --base <merge-base>` | 0; 0; 0; clean; 0; 0; 0 | check 0 error 0 warn; logic 857; UI 818; greps no hit (526 added lines); parity 0 error 0 warn; `security-quality: PASS (52 changed files, 1 security scope(s))`. Build and `bun audit` skipped: no route, config, or dependency change. Logs `/tmp/fiori-data-table/verify/` |
| security | T16 evidence update | codex:gpt-6.2-sol | 211f534a → 430cf753 | `/tmp/fiori-data-table/fe/spec-5.txt` | 0; Outcome: succeeded | Scope through 211f534a; CODE r1 fixes re-reviewed, no finding; O7 baseline in `Re-review:` (L077). Merged into the feature branch as e113a10d; `check:security` rerun PASS |
| review-CODE | branch r1 | agy:gemini-4-neon-high | 2dcd124c | `agy --mode plan --sandbox`, slices B1 (records, skills) and B2 (`ui.md`, lessons) | APPROVED, 2dcd124c, 7 low open (fixed next commit) | [code branch r1](../reviews/2026-12-24-fiori-data-table-code-branch-r1.md) |
| task | branch r1 fix | claude:opus-5-5 (ARC) | 2dcd124c → next commit | `lessons.ts check`; `check:workflow`; `git diff --check` | 0; 0; 0 | B1-F1–F3, B2-F1–F4 fixed (documentation only). no lesson |
| qa | T20 black box (first pass) | orchestrator (claude:opus-5-5, QA) | a21dc7ec | `tools/run-pages.sh` (inspector 390/768/1280, nine views); `tools/run-measure.sh` 768–1440; `tools/table-small.js`; `tools/ac15.mjs` | 0 | No sideways scroll anywhere; header and cell 12 px; only status pills under 12 px in tables (Q7); AC15 PASS. FAIL: AC3, AC4, AC14 and AC16 negative parts (Kategori and Log Aktivitas stayed in full mode at a 668 px container) → user D4. Lesson L243 |
| launch | QA D4 fix | codex:gpt-6.2-sol (medium, Pro/Max home) | 430cf753 → b2b0d956 | same command with `/tmp/fiori-data-table/fe/spec-6.txt` | 0; Outcome: completed | Report `/tmp/fiori-data-table/fe/out-6.txt` |
| task | QA D4 fix | codex:gpt-6.2-sol | 430cf753 → b2b0d956 | `test:ui src/test/category src/test/activity-log src/test/components/table`; `typecheck` | 1 → 0; 0 | Thresholds 700 (Kategori, Log Aktivitas); 668 px container tests (`/tmp/fiori-data-table/fe/d4-*.log`). Lesson L243 |
| verify | QA D4 fix | orchestrator (claude:opus-5-5, QA) | 94f2e51f | `apps/web check` (8192); `test:ui`; `verify-greps.ts --include-ui`; `check:security`; `check-parity.ts --strict`; route tree | 0; 0; 0; 0; 0; clean | check 0/0; UI 820; greps no hit (544 lines); `security-quality: PASS (53 changed files, 1 security scope(s))`; parity 0/0. `test:logic` 857 reused: no logic file changed since O7 |
| security | T16 evidence update (D4) | codex:gpt-6.2-sol | b2b0d956 → 8d4460f8 | `/tmp/fiori-data-table/fe/spec-7.txt` | 0; Outcome: succeeded | Scope through b2b0d956; D4 fix re-reviewed, no finding; merged as ff9731a1; `check:security` PASS |
| qa | T20 black box (after D4) | orchestrator (claude:opus-5-5, QA) | ff9731a1 | `tools/bb-activity.mjs`; `tools/run-measure.sh` Kategori and Log Aktivitas; inspector Kategori and Log Aktivitas | 0 | AC3, AC4, AC13, AC14, AC16 PASS in the browser; no sideways scroll; evidence `.design-board/fiori-data-table-qa/` |
| qa | T21 white box | orchestrator (claude:opus-5-5, QA) | ff9731a1 | `git diff 4c3717e7..HEAD -- packages apps/api apps/web/src/app`; read BR1–BR9 code paths and test titles | 0 (empty diff) | WB1–WB9 PASS with `path:line` and test names in the [QA report](../qa/2026-12-24-fiori-data-table.md); no backend, contract, or route change |
| self-review QA | T22 | orchestrator (claude:opus-5-5, QA, Mikael Aditya N) | f1cdd12b | `docs/qa/README.md` checklist | – | Every AC1–AC16 has a BB row, every BR1–BR9 a WB row with `path:line` and its test; Q1 with owner and fix commit b2b0d956, Q2 accepted with reason; density table (N5); security section matches the evidence file; no secret or personal data in the evidence. QA final review round next |
| review-CODE | branch r2 | agy:gemini-4-neon-high | 88efdf0e | `agy --mode plan --sandbox` (delta `2dcd124c..88efdf0e` without `docs/qa`, `docs/reviews`, `docs/plans`) | APPROVED, 88efdf0e, 3 low | [code branch r2](../reviews/2026-12-24-fiori-data-table-code-branch-r2.md). R2-F1, R2-F2 (L243) fixed in this commit; R2-F3 (comment sentence length in FE code) deferred to a follow-up |
| review-QA | final r1 | agy:gemini-4-neon-high | 88efdf0e | `agy --mode plan --sandbox` (diff `4c3717e7..88efdf0e`, QA report, every review file) | APPROVED, 88efdf0e, 3 low | [qa final r1](../reviews/2026-12-24-fiori-data-table-qa-final-r1.md). F1–F3 fixed in this commit; script outputs saved in `.design-board/fiori-data-table-qa/runs/` (rerun at code `8d4460f8`, values unchanged) |
| finish | §3 records | claude:opus-5-5 (ARC, Mikael Aditya N) | 7157ecb0 → next commit | `bun run team:queue`; `check:workflow`; `lessons.ts check` | 0; 0; 0 | `docs/prd/README.md` had no row for this change: row added (`ticket`, `qa`, `Next: QA`); `team:queue` derives `qa-passed` from the PASS QA report. Lesson L244. The delta goes to QA final review r2 |
| review-QA | final r2 | agy:gemini-4-neon-high | 29ffa079 | `agy --mode plan --sandbox` (delta `88efdf0e..29ffa079`: QA report fixes, L243, PRD row, L244, records, ledger) | APPROVED, 29ffa079, 1 low | [qa final r2](../reviews/2026-12-24-fiori-data-table-qa-final-r2.md). Q2-F1 (stale CODE branch line in the QA report) fixed in this commit |
| hand-off | T23 | orchestrator for QA (claude:opus-5-5, Mikael Aditya N) | 29ffa079 → this commit | `bun scripts/check-protected-branch.ts`; `bun run check:positions -- --base <merge base> --head HEAD`; `bun scripts/check-commit-msg.ts --range <base>..HEAD`; `bun run check:security -- --base <merge base> --head HEAD`; `check-parity.ts --strict`; `check:bun`; `check:workflow`; `verify-greps.ts --include-ui` | 0; 0; 0; 0; 0; 0; 0; 0 | QA sign-off in the [QA report](../qa/2026-12-24-fiori-data-table.md) (PASS). Final verify: suites reused from row `verify | QA D4 fix` at 94f2e51f (`apps/` and `packages/` unchanged since; later commits are docs, QA report, records, lessons, PRD row, ledger). Readiness: Ready for PR. Finish: push + draft PR into `dev` + CI check |
