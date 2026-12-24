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
| AC13 | BR6 | Given a table with pin controls (Log Aktivitas), when the pin button of "Email" gets hover or keyboard focus, then a `Tooltip` with "Atur pin Email" shows, and the button has no `title` attribute | `/activity-log` | UI test |
| AC14 | BR7 | Given Log Aktivitas at 1024 px with "Email" in the pop-in line, when the user opens "Kolom", then "Email" is checked; when the user unchecks it, then the pop-in line no longer shows "Email"; when checked again, it returns | `/activity-log` | UI test |
| AC15 | BR8 | Given page 2 of Tiket Saya, when the width changes from 1440 to 1024 px, then the URL keeps `page` and `take` and the same rows show | `/ticket` | QA black box |

### Abuse cases

N/A: presentation only. No money, stock, posted document, permission, export, upload, or import.
Permission gating (`requirePermission`, `<Can>`, `allowed_actions`) stays as it is.

### Coverage

| # | Category | Status | Source |
|---|---|---|---|
| C1 | Problem and outcome | Clear | user brief; baseline measure; audit C-16, C-17, D-14 |
| C2 | Actors, permissions, scope | Clear | seven screens and their roles; no permission change |
| C3 | Scope and non-goals | Clear | user answers Q1, Q4, Q5, Q7 |
| C4 | Rules and examples | Clear | BR1–BR8, AC1–AC15 |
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
- ASSUMPTION A1 → BR3 covers every text in `components/ui/table/`, also the pagination label,
  the column settings heading, the sortable header, and the selection toolbar. They are table
  text, not badges.
- ASSUMPTION A2 → The list loading mode of every screen stays as it is (BR8), so the
  per-screen list mode question of `AGENTS.md` → Open decisions does not apply.
- ASSUMPTION A3 → Column labels in title case ("Aktivitas", "Email") feed the pop-in line and
  "Kolom". The header CSS keeps them uppercase on screen.

### Ready

Ready: 2026-12-24, Mikael Aditya N (SA). Next: SA (`ui.md` requirements in `feature-design`).
