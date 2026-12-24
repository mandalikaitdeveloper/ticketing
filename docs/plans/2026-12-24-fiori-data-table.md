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
  `features/ticket/components/queue/queue-rows.tsx` (date option only); `docs/DESIGN.md`,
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
- `column-pin-control.tsx:29` sets `title` on the trigger. `queue-rows.tsx:28` imports `Tooltip`
  and `useTooltipFocusReturn` for icon buttons: the pattern exists.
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
- List loading modes (unchanged): Kategori unpaged (one page of all rows), the other six paged.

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
| BR1 | From 768 px up, wherever a screen shows a `DataTable`, the table fits its container: no sideways scroll. Low-priority columns move into the pop-in line; other text wraps | DS-L08; user answers Q1, Q4, Q9–Q12 | `components/ui/table/`, each caller | planned |
| BR2 | Low-priority (pop-in) columns per table: Tiket Saya: Jenis, Prioritas, Diperbarui. Antrean Saya: Pemohon, Prioritas, Diperbarui. Log Aktivitas: Aktivitas, Email. Kategori: Urutan. Hari Libur and Departemen: none (text wraps). Penugasan Tiket: unchanged | user answers Q9–Q12 | column files | planned |
| BR3 | Table text is 12 px or more: header, cell, pop-in line, full-width row, scroll hint, selection toolbar, column settings, pagination, and sortable header. Header stays bold uppercase. Badges and pills keep their size | user answers Q2, Q3, Q7 | `components/ui/table/`, column files, `DESIGN.md` Typography | planned |
| BR4 | Date and time columns align right with tabular figures, header included, through one column option of `DataTable`. Exception: a date that is the row identifier (Hari Libur "Tanggal") stays left (DS-G02) | DS-G03; user answer Q6 | `components/ui/table/`, column files, `DESIGN.md` DS-G03 | planned |
| BR5 | Number columns align right, header included (DS-G03 as written) | DS-G03, DS-T02; audit D-14 | Kategori "Urutan" | planned |
| BR6 | The column pin control shows its name in a `Tooltip` on hover and on keyboard focus; it has no `title` attribute | DS-B05, DS-A03, DS-N02 | `column-pin-control.tsx` | planned |
| BR7 | "Kolom" shows a column as visible while it sits in the pop-in line. Unchecking it removes the column from the pop-in line; checking it again brings it back | CODE r1 F3 of #221 | `column-settings.tsx`, `data.tsx` | planned |
| BR8 | Data, endpoints, permissions, order, URL state, and the list loading mode of every screen do not change | AGENTS.md → Open decisions; user brief | every caller | planned |
| BR9 | A pop-in column has no pin control, and a saved pin on it is ignored. The other columns keep their pin control | user design answer D1 (2026-12-24) | `components/ui/table/` | planned |

### Acceptance criteria

| ID | BR | Example (Given / When / Then) | Screen | Proof |
|---|---|---|---|---|
| AC1 | BR1, BR2 | Given Tiket Saya at 1024 px (container 718 px), when the table shows, then `scrollWidth` equals `clientWidth`, the header holds Tiket, Status, Target, and each row has a pop-in line "Jenis: … · Prioritas: … · Diperbarui: …" | `/ticket` | QA black box (CDP) |
| AC2 | BR1, BR2 | Given Antrean Saya tab "Perlu Ditutup" at 1024 px, when the table shows, then no sideways scroll, the header holds Tiket, Status, Target, Aksi, and the pop-in line holds Pemohon, Prioritas, Diperbarui | `/ticket/worklist` | QA black box |
| AC3 | BR1, BR2 | Given Log Aktivitas at 1024 px (container 668 px), when the table shows, then no sideways scroll, the header holds Waktu and Deskripsi, and the pop-in line holds Aktivitas and Email | `/activity-log` | QA black box |
| AC4 | BR1, BR2 | Given Kategori at 768 px, when the table shows, then no sideways scroll and "Urutan" shows in the pop-in line | `/category` | QA black box |
| AC5 | BR1 | Given Hari Libur at 768 and 1024 px (container 668 px; 681 px today), when the table shows, then no sideways scroll and no pop-in line: the date and name wrap | `/holiday` | QA black box |
| AC6 | BR1 | Negative: given a 100-character category name, a 120-character ticket title, a 60-character department, and a 100-character holiday name at 768 and 1024 px, when the rows show, then the text wraps and no table scrolls sideways | all touched | QA black box (long-text rows on scratch DB) |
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
| C13 | Completion signal | Clear | AC1–AC15; inspector at 390, 768, 1280 px; CDP widths at 768, 1024, 1280, 1440 px |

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
| G2 | Date option (BR4) | `ColumnMeta.date?: true`. The header content and the cell align right (as `align: "end"`), and the cell gets `tabular-nums`. In the pop-in line the value keeps `tabular-nums`. The identifier date of Hari Libur does not set it |
| G3 | Pin `Tooltip` (BR6) | `Tooltip` > `TooltipTrigger asChild` > `PopoverTrigger asChild` > `Button`, with `useTooltipFocusReturn` as the queue row menu does (`queue-rows.tsx:52-60`). Tooltip text: "Atur pin <label>"; for a pinned column "Atur pin <label> (pin kiri)" or "(pin kanan)", the state the `title` showed. The `aria-label` stays "Atur pin <label>". No `title` attribute |
| G4 | Pop-in columns and pins (BR9) | A column with `meta.popIn` is not pinnable: the grid renders no `ColumnPinControl` for it, and the pinning normalizer drops its id from the table state. A saved pin on it stays in storage but has no effect |
| G5 | "Kolom" during pop-in (BR7) | `ColumnSettings` reads the checked state from the user visibility (`columnVisibility`), not from the grid visibility that hides pop-in columns. A toggle writes the user visibility, as today; a hidden pop-in column leaves the pop-in line |
| G6 | Pop-in values | The pop-in line shows a column only when its value is not empty (`data-table-grid.tsx:84-90`). A pop-in column therefore needs an accessor that returns the shown text, for example the priority label with "Belum ditetapkan" |
| G7 | Thresholds (BR1) | Each caller passes `popInThreshold` per table and view. The value is at least the full-mode width of the table (every column in the header) with the long-text rows of AC6 and 12 px text, measured with CDP at the execution checkpoint. The plan ledger records each measure, as `queue-rows.tsx:27-29` does |

### Per screen

| Screen | Header columns | Pop-in columns | Date columns (G2) | Wrap and other |
|---|---|---|---|---|
| Tiket Saya `/ticket` | Tiket, Status, Target | Jenis, Prioritas, Diperbarui | Target, Diperbarui | accessors for Jenis and Prioritas labels (G6) |
| Antrean Saya `/ticket/worklist` | Tiket, Status, Target, Aksi | Pemohon, Prioritas, Diperbarui (not on "Aktif") | Target, Diperbarui | Pemohon shows the department in brackets inside the pop-in line, like the queue (`queue-rows.tsx:91-96`) |
| Log Aktivitas `/activity-log` | Waktu, Deskripsi | Aktivitas, Email | Waktu | headers in title case with `meta.label` ("Waktu", "Aktivitas", "Email", "Deskripsi"); the header CSS keeps uppercase (A3) |
| Kategori `/category` | Kategori, Status, Aksi | Urutan | – | "Urutan" uses `align: "end"` on the column (header right, BR5); the 9 px header spans go |
| Hari Libur `/holiday` | Tanggal, Nama, Aksi | – | – (identifier) | "Tanggal" and "Nama" wrap; the row buttons wrap; the 9 px header spans go |
| Departemen `/department` | Departemen, Status, Aksi | – | – | text only |
| Penugasan Tiket `/ticket/assignment` | unchanged | unchanged | Dibuat, Target, Diperbarui | the local `dateColumnMeta` becomes `date: true`; no visual change |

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
  `frontend-design/references/visual-alignment.md:121`, and the DS-G03 line
  `frontend-design/SKILL.md:91`. The pop-in, `Sheet`, and L238–L240 skill sync stays N9.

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
