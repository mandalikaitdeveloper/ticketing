# QA: Fiori benchmark of Penugasan Tiket

Date: 2026-12-24 · Branch: `feature/fiori-ticket-assignment` · Plan: [2026-12-24-fiori-ticket-assignment](../plans/2026-12-24-fiori-ticket-assignment.md)
Modules: [ticket/assignment](../modules/ticket/assignment/README.md) → `ui.md` → "Fiori benchmark (2026-12-24)"
Head commit: `48e5730c`, the code head that this report checks. The report commit and the review records come after it · Team mode: team · QA holder: Mikael Aditya N
Result: PASS · Sign-off: Mikael Aditya N, 2026-12-24

## Environment

- API: `localhost:4000` (main checkout, `bun src/server.ts`, backend unchanged on this branch) · Web: `localhost:4001` (`vite dev` in the feature worktree at the head above) · Database: `ticketing_uiaudit` (scratch, 11 seeded tickets; never the development or production database) · Redis 6390 db 13
- Long text for AC3: in the scratch database only, the titles of TKT-1 and TKT-7 are 100 characters, and the display name of the department "keuangan" is 60 characters.
- Accounts per role: IT Admin "Dewi Admin IT" (admin preset). The session was minted with a scratch script; the browser got only the `TICKETING-REFRESH-TOKEN` cookie. The real ERP login is not exercised.
- Tools: the `sap-fiori` inspector (`inspect.mjs`, Chromium) at 390, 768, and 1280 px with the keyboard tab walk on, plus the emulated dark, high-contrast, and forced-colors modes at 1280 px. Chrome DevTools Protocol scripts for widths and interaction (`/tmp/fiori-assign/tools/`: `table.js`, `page1023.js`, `ac16.mjs`, `interact.mjs`). Evidence: `.design-board/fiori-ticket-assignment-qa/` (run 1) and `.design-board/fiori-ticket-assignment-qa/run2/` (after the Q1–Q3 fixes); both are gitignored.
- Runs: run 1 at `94ba2b7d`, run 2 at `4733979a`, width recheck at `48e5730c`.

## Black box

Cases from AC1–AC16 of the plan (`## Discovery` → Acceptance criteria). "Inspector" means the `sap-fiori` inspector at 390, 768, and 1280 px. "CDP" means the width script: the table scroll container `clientWidth` and `scrollWidth`, with the sidebar open.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | Open `?view=assigned` (6 rows) at 1024 px; CDP | `scrollWidth` = `clientWidth`; staff, priority, target, and update time visible per row | 718 = 718. Header: Tiket, Status, Staf IT, Target, Aksi; "Prioritas" and "Diperbarui" in the pop-in line of each row | PASS | `cdp-widths-run2.txt`, `cdp-widths-run3.txt`, `run2/assigned/page-queue-assigned-1280.png` |
| BB2 | AC1 | boundary | Same view at 1023, 1280, and 1440 px | Cards at 1023 with no page scroll; no sideways scroll at 1280; all columns at 1440 | 1023: cards, page `scrollWidth` 1023 = viewport. 1280: 974 = 974, pop-in. 1440: 1134 = 1134, all nine columns | PASS | `cdp-widths.txt`, `cdp-widths-run3.txt` |
| BB3 | AC2 | main | Open `?view=unassigned` at 1024, 1280, and 1440 px; CDP | No sideways scroll | 1024: 718 = 718 (pop-in). 1280: 974 = 974 (all columns). 1440: 1134 = 1134 | PASS | `cdp-widths-run2.txt` |
| BB4 | AC3 | negative | Both views with the 100-character titles and the 60-character department at 1024 and 1280 px | The text wraps; no sideways scroll | The titles wrap inside the "Tiket" cell; the department wraps in the pop-in line and in the "Pemohon" cell; every width keeps `scrollWidth` = `clientWidth` | PASS | `run2/*/page-queue-*-1280.png`, `cdp-widths-run2.txt` |
| BB5 | AC4 | main | Inspector tab walk on `?view=assigned` | No `focus-obscured` FAIL | No `focus-obscured` finding (the baseline had one FAIL at 1280 px on "Atur pin Target"). Two AAA `focus-partly-obscured` WARN name the TanStack Devtools button, a development-only overlay | PASS | `run2/assigned/report-queue-assigned.md` |
| BB6 | AC5 | main | Open the queue at 1280 px | No "Atur pin …" button; "Aksi" at the right edge | No pin button in the header row; "Aksi" is the last, pinned column | PASS | `run2/assigned/page-queue-assigned-1280.png` |
| BB7 | AC6 | negative | Kategori table (UI test) | Its pin controls stay | `data-table-grid.test.tsx` → "shows pin controls by default and can hide them while keeping the end pin" passes in the final `test:ui` run | PASS | final `test:ui` 794/794 |
| BB8 | AC7 | negative | 390 px: "Filter", pick "Ditolak", close without "Terapkan" (UI test) | URL and list unchanged | `ticket-queue.test.tsx` → "drops compact choices on close and applies them with page reset only on Terapkan" passes | PASS | final `test:ui` |
| BB9 | AC8 | main | 390 px: open "Filter" in the browser; UI test for "Terapkan" | Bottom `Sheet` "Filter tiket"; "Terapkan" writes `status=rejected`, `page=1`, badge "Ditolak" | The `Sheet` opens from the bottom with the view name, four labeled selects, and "Terapkan"; the four selects and "Terapkan" measure 44 px high. The UI test above covers the URL, page, and badge | PASS | `run2/sheet-390.png`, `/tmp/fiori-assign/qa/interact.txt` |
| BB10 | AC9 | main | "Atur Ulang" in the `Sheet` (UI test) | Pending choices reset; URL changes only after "Terapkan" | Covered by the same `ticket-queue.test.tsx` case; passes | PASS | final `test:ui` |
| BB11 | AC10 | main | Inspector at 390 and 768 px on both views | No `touch-target` WARN on a queue or pager control | No `touch-target` finding on either view (the baseline had 7 targets below 44 px) | PASS | `run2/*/report-queue-*.md` |
| BB12 | AC11 | main | Inspector on both views; UI test for focus | No `icon-tooltip` WARN on the pager; focus shows the `Tooltip` | The only `icon-tooltip` WARN names the TanStack Devtools button (development only). `data-table-pagination.test.tsx` → "shows a keyboard tooltip and sizes compact pager targets to 44px" passes | PASS | `run2/*/report-queue-*.md`, final `test:ui` |
| BB13 | AC12 | main | 390 px card | One link with number and title; "Tugaskan" separate | `ticket-queue.test.tsx` → "gives the queue card one detail link and a separate raised action group" passes; the screenshot shows "Tugaskan" and the menu beside the date, outside the link text | PASS | `run2/unassigned/page-queue-unassigned-390.png` |
| BB14 | AC13 | main | 1280 px, `?view=unassigned` (status "Baru") | Trigger reads "Status: Baru"; no choice reads the "all" label | "Status: Baru" and "Semua jenis permintaan"; on "Sudah Ditugaskan" all four read "Semua …" | PASS | `run2/*/page-queue-*-1280.png` |
| BB15 | AC14 | main | 1280 and 1440 px | "Dibuat" and "Target" right-aligned with header and `tabular-nums`; "Diperbarui" the same at full width; pop-in date `tabular-nums` | Right-aligned in both views; a date breaks only before the time. `ticket-queue.test.tsx` date-cell cases for "Dibuat", "Target", and "Diperbarui" pass | PASS | `run2/unassigned/page-queue-unassigned-1280.png`, final `test:ui` |
| BB16 | AC15 | main | 1280 px: "Tugaskan" on TKT-5 in the browser (staff cached); UI tests for slow staff | First focus on PIC; while loading, on the dialog; a user move is kept | Focus after 150 ms and after 2.5 s: the "Pilih staf IT" combobox (PIC). `assignment-dialog.test.tsx` → "assignment dialog initial focus (AC15)" passes | PASS | `run2/assign-dialog-1280.png`, `interact.txt` |
| BB17 | AC16 | main | `?view=assigned&priority=high&take=1&page=2` at 1280 px, then resize to 390 px without reload | URL keeps `view`, filters, `page`, `take`; same rows as cards | URL unchanged; TKT-1 in the table, then TKT-1 as a card; the pager stays | PASS | `/tmp/fiori-assign/qa/ac16.txt` |

## White box

Rows from BR1–BR11. The final `test:ui` run (84 files, 794 tests) and the web gate (logic 857, arch 10) ran at `48e5730c`.

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, AC1–AC3 | `components/ui/table/data.tsx:137`, `features/ticket/components/queue/queue-rows.tsx:29-30` | Pop-in when the container is unmeasured or below the threshold (1100, 835); full mode at or above | `data-table-pop-in.test.tsx` → "moves low-priority columns into ordered description pairs until the table is wide enough"; `ticket-queue.test.tsx` → "keeps Aksi last and moves the low-priority columns into pop-ins at narrow table widths" (stubs 1134) | PASS | Thresholds from the CDP measure (plan ledger, T13) |
| WB2 | BR2, AC4 | `components/ui/table/use-column-pinning.ts:145-147` | Scroll padding start, end, and top, each capped at half the container | `use-column-pinning.test.ts` → "reserves space for sticky columns and the header, capped at half the scroll container" | PASS | |
| WB3 | BR3, AC5, AC6 | `components/ui/table/data-table-grid.tsx:308`, `queue-rows.tsx:149` | `showPinControls` false hides the control; the default keeps it | `data-table-grid.test.tsx` → "shows pin controls by default and can hide them while keeping the end pin" | PASS | |
| WB4 | BR4, AC7–AC9 | `features/ticket/components/queue/queue-filters.tsx:53-62`, `:126-158` | Pending choices live in local state; only "Terapkan" writes the URL; closing clears them; `lg` closes the `Sheet` | `ticket-queue.test.tsx` → "drops compact choices on close and applies them with page reset only on Terapkan"; "sizes the compact controls and returns focus to search when the viewport reaches lg" | PASS | |
| WB5 | BR5, AC10 | `components/ui/table/data-table-pagination.tsx:67`, `:99`; `queue-filters.tsx` compact props | `max-lg` 44 px classes on pager, page size, search, "Filter", "Muat Ulang", `Sheet` controls | `data-table-pagination.test.tsx` → "shows a keyboard tooltip and sizes compact pager targets to 44px"; `ticket-queue.test.tsx` → "gives Muat Ulang a 44px target below lg" | PASS | |
| WB6 | BR6, AC11 | `data-table-pagination.tsx:94-108` | Each icon pager button in a `Tooltip` with its name | Same pagination test | PASS | |
| WB7 | BR7, AC12 | `features/ticket/components/table/columns.tsx:10-14`, `queue-rows.tsx:46` | Stretched link on the card; actions in a raised sibling group | `ticket-queue.test.tsx` → "gives the queue card one detail link and a separate raised action group" | PASS | |
| WB8 | BR8, AC13 | `features/ticket/components/filter-select.tsx:21` | Desktop prefix "Label: value"; a value without a label falls back to the "all" label | `ticket-queue.test.tsx` → "prefixes desktop choices and keeps field names for assistive technology" and the staff loading-label case (CODE track r1 F1); `worklist.test.tsx` field-name queries | PASS | |
| WB9 | BR9, AC14 | `queue-rows.tsx:109`, `:116`, `:123`, `:127` | `QueueDate` keeps the date part together; end alignment and `tabular-nums` through `dateColumnMeta` | `ticket-queue.test.tsx` date-cell cases ("Dibuat", "Target", "Diperbarui") and the pop-in `tabular-nums` assertion | PASS | |
| WB10 | BR10, AC15 | `features/ticket/components/assignment/use-initial-pic-focus.ts:7-24`, `assignment-dialog.tsx:114` | Focus moves to PIC once, only while the dialog itself holds the focus; cleared on blur and after the first move | `assignment-dialog.test.tsx` → "assignment dialog initial focus (AC15)" cases, "keeps focus on the dialog background after a failed submit with cached staff", "keeps the default first focus when the form has no PIC", "keeps PIC disabled when the directory fails" | PASS | |
| WB11 | BR11, AC16 | `queue-rows.tsx:31`, `:147` | Page sizes and page state come from the URL; the layout switch does not write the URL | `ticket-queue.test.tsx` URL cases ("writes the type filter to the URL search and resets the page to 1" and the tab cases); BB17 | PASS | No data, order, or endpoint change |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| fe | `docs/reviews/2026-12-24-fiori-ticket-assignment-fe-security.md` | 0 | PASS |

The `Re-review:` line names `security-quality: PASS (37 changed files, 1 security scope(s))` at `61695381`; the O7 rescan at `48e5730c` printed the same line. Later commits add only this report, review records, and ledger rows.

CODE review (another model family, `agy:gemini-4-neon-high`): track loop r1 REVISE, r2 REVISE, r3 APPROVED ([r3](../reviews/2026-12-24-fiori-ticket-assignment-code-track-r3.md)); branch loop r1 APPROVED with 3 low, r2 APPROVED with 1 low, r3 APPROVED ([r3](../reviews/2026-12-24-fiori-ticket-assignment-code-branch-r3.md)).

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | Inspector `label-bold` (run 1) | Pop-in labels were `font-semibold`; Fiori labels use the default weight and the label color | FE | fixed in `9d8714fb` |
| Q2 | low | BB4 (run 1) | The department in the pop-in line kept `text-xs` inside the 11 px line, so it looked larger | FE | fixed in `044aa038` |
| Q3 | low | BB15 (run 1) | "Dibuat" wrapped onto three lines in a 93 px column in full mode; "Target" and "Diperbarui" could do the same | FE | fixed in `c7f3432a` and `61695381` |

Observations outside this change:

- O1: the inspector reports a `contrast` FAIL for the "Cari tiket" placeholder only in the emulated dark and high-contrast-dark modes. Dark mode is a target, not implemented (`AGENTS.md` → Open decisions). The light mode has no contrast FAIL.
- O2: the TanStack Devtools button (development build only) causes the `icon-tooltip` WARN and the two AAA `focus-partly-obscured` WARN.
- O3: `small-text` WARN at 1280 px: the `DataTable` cell text and the pop-in line use 11 px, the shell version label 10 px. This is the table typography of the FE foundation, not a new size of this branch. Follow-up: the DataTable Fiori branch.
- O4: CODE track r1 F3 (low): `ColumnSettings` shows a pop-in column as hidden while the pop-in is active. No caller combines `popInThreshold` with the column-settings toolbar. Follow-up: the DataTable Fiori branch, together with the pin control `title` attribute (DESIGN.md → Known Deviations).

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-24.
