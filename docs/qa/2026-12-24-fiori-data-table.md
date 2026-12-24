# QA: fiori-data-table

Date: 2026-12-25 · Branch: `feature/fiori-data-table` · Plan: [2026-12-24-fiori-data-table](../plans/2026-12-24-fiori-data-table.md)
Modules: [category](../modules/category/ui.md), [holiday](../modules/holiday/ui.md), [department](../modules/department/ui.md), [ticket](../modules/ticket/ui.md), [ticket/work](../modules/ticket/work/ui.md); shared `DataTable` (`apps/web/src/components/ui/table/`) and Log Aktivitas (no module docs, audit D-20)
Head commit: `b2b0d956`, the code head that this report checks. The report commit and the review records come after it · Team mode: team · QA holder: Mikael Aditya N
Result: PASS · Sign-off: Mikael Aditya N (QA), 2026-12-25

## Environment

- API: `127.0.0.1:4000` (orchestrator worktree, `/tmp/ui-audit/env.sh`) · Web: `localhost:4001` (Vite from the `fe` worktree at the code head) · Database: `ticketing_uiaudit` (scratch; never the development or production database), Redis port 6390 DB 13
- Accounts per role: IT Admin → `ua-admin` (Dewi Admin IT); Pemohon → `ua-pemohon` (Rina Pemohon); Staf IT → `ua-staf2` (Sari Staf IT). Sessions minted with `/tmp/ui-audit/mint.ts`; no password is used
- Long-text rows (plan N3): a 100-character category name, a 120-character title on tickets 1, 2, 4, 11, a 60-character department display name, a 100-character holiday name, and a 255-character activity description with a 60-character email. `logging_activities.description` is `VarChar(255)`, so the 300 characters of AC6 cannot exist; 255 is the column maximum. Originals and `restore.sql` in `/tmp/fiori-data-table/scratch-orig/`
- Tools: Chrome through CDP (`/tmp/fiori-data-table/tools/`), the `sap-fiori` inspector (`inspect.mjs`, widths 390, 768, 1280), Vitest (UI and logic suites)
- Evidence folder: `.design-board/fiori-data-table-qa/` (inspector reports and screenshots in `inspect/`, black box screenshots in `bb/`, script outputs in `runs/` (rerun at code `8d4460f8` = `b2b0d956` for `apps/`, 2026-12-25), width measures `widths-*.txt`, full-mode minimums `minw-*.txt`)

## Black box

Widths are the browser viewport, sidebar open. At 768 and 1024 px the table container is 668 px (Tiket Saya and Antrean Saya 718 px); at 1280 px 924 px (974 px); at 1440 px 1084 px.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | Pemohon opens `/ticket` at 1024 px | No sideways scroll; header Tiket, Status, Target; pop-in "Jenis · Prioritas · Diperbarui" | `scrollWidth` 718 = `clientWidth` 718; header Tiket 317, Status 230, Target 170; pop-in line under each row | PASS | `widths-final.txt` (`/ticket 1024`) |
| BB2 | AC2 | main | Staf IT opens `/ticket/worklist?tab=to_close` at 1024 px | No sideways scroll; header Tiket, Status, Target, Aksi; pop-in Pemohon, Prioritas, Diperbarui | no scroll; header Tiket, Status, Target, Aksi; pop-in pairs present | PASS | `widths-final.txt` (`to_close 1024`); UI test `worklist.test.tsx` "keeps the core columns and renders valid pop-in pairs on Perlu Ditutup" |
| BB3 | AC3 | main | IT Admin opens `/activity-log` at 1024 px | No sideways scroll; header Waktu, Deskripsi; pop-in Aktivitas, Email | container 668 = scroll 668; header `created_at`, `description`; pop-in `dt` Aktivitas, Email (after D4) | PASS | `runs/bb-activity.json` → `ac3_1024`; `bb/bb-activity-1024.png`; first pass FAIL → finding Q1 |
| BB4 | AC4 | main | IT Admin opens `/category` at 768 px | No sideways scroll; "Urutan" in the pop-in line | header Kategori 322, Status 109, Aksi 236; Urutan in the pop-in line; no scroll (after D4) | PASS | `widths-d4.txt` (`/category 768`); first pass FAIL → finding Q1 |
| BB5 | AC5 | main | IT Admin opens `/holiday` at 768 and 1024 px | No sideways scroll; no pop-in line; date and name wrap | no scroll at both widths (681/668 px before); no pop-in row; Tanggal and Nama wrap | PASS | `widths-final.txt` (`/holiday`) vs `widths-baseline.txt` |
| BB6 | AC6 | negative | Long-text rows; every touched table at 768, 1024, 1280, 1440 px | Text wraps; no table scrolls sideways | 0 of 36 measures scroll (nine views × four widths); long title, name, and description wrap | PASS | `widths-final.txt`, `widths-d4.txt` (`"scroll": true` count 0) |
| BB7 | AC7 | negative | `/ticket` and `/activity-log` at 1440 px | Every column in the header; no pop-in line | Tiket Saya: Tiket, Status, Jenis, Prioritas, Target, Diperbarui; Log Aktivitas: Waktu, Aktivitas, Email, Deskripsi; no pop-in row | PASS | `widths-final.txt`, `widths-d4.txt` (`1440`); `runs/bb-activity.json` → `ac16_1440.popIn` = null |
| BB8 | AC8 | main | Inspector on nine views at 390, 768, 1280 px; DOM scan of sub-12 px text inside each table at 1280 px | No `small-text` element inside a table except a badge or pill; header and cell 12 px | header and cell 12 px on every view; inside tables only `span.rounded-full` status pills (9 px Kategori, 10 px Log Aktivitas, Q7). `small-text` counts fell on every screen (for example Penugasan "Sudah Ditugaskan" 131 → 5 at 1280 px) | PASS | `inspect/report-*.md`; `runs/table-small.txt` (seven tables at 1280 px) |
| BB9 | AC9 | main | Kategori and Hari Libur headers | No header span with `text-[9px]` | no `text-[9px]` in `apps/web/src/components/ui/table`; headers are plain text | PASS | UI tests `category-page.test.tsx` "uses the standard header size and title-case pin labels", `holiday-page.test.tsx` "uses standard-sized holiday headers and lets the name and left-aligned date wrap" |
| BB10 | AC10 | main | Tiket Saya, Antrean Saya, Log Aktivitas | Target, Diperbarui, Waktu right aligned with `tabular-nums`, header included; pop-in date keeps `tabular-nums` | as expected | PASS | UI tests `ticket-list.test.tsx` "aligns Target and Diperbarui to the right with tabular figures in full mode", `worklist.test.tsx` "aligns Target and Diperbarui to the right with tabular figures", `activity-log-page.test.tsx` "aligns Waktu to the right with tabular figures", `data-table-pop-in.test.tsx` (`dd.tabular-nums`); screenshots `inspect/page-toclose-1280.png`, `bb/bb-activity-1440.png` |
| BB11 | AC11 | negative | Hari Libur | Tanggal stays left and bold | Tanggal not right aligned, identifier stays left | PASS | UI test `holiday-page.test.tsx` "uses standard-sized holiday headers and lets the name and left-aligned date wrap" |
| BB12 | AC12 | main | Kategori at 1280 px | Urutan header and cells right aligned | as expected | PASS | UI test `category-page.test.tsx` "aligns the Urutan header and cells to the right in full mode"; `inspect/page-category-1280.png` |
| BB13 | AC13 | main | IT Admin on `/activity-log` at 1440 px; keyboard focus on "Atur pin Waktu" | Tooltip "Atur pin Waktu"; no `title` | tooltip "Atur pin Waktu"; `title` absent; no `title` in the table header | PASS | `runs/bb-activity.json` → `ac13`; `bb/bb-activity-ac13.png` |
| BB14 | AC14 | main | `/activity-log` at 1024 px; "Kolom" → Email; uncheck; check | Email checked in pop-in mode; uncheck removes it from the pop-in line; check brings it back | `checked` → `unchecked` (pop-in Aktivitas) → `checked` (pop-in Aktivitas, Email) | PASS | `runs/bb-activity.json` → `ac14_*`; `bb/bb-activity-ac14.png` |
| BB15 | AC15 | main | Pemohon on `/ticket?page=2&take=5` at 1440 px; resize to 1024 px | URL keeps `page` and `take`; same rows | `/ticket?page=2&take=5` and TKT-7 at both widths | PASS | `runs/ac15.json` → `at1440`, `at1024` |
| BB16 | AC16 | negative | Saved pin `{"start":["email"]}` in `activity-log-list-pinning`; reload at 1440 px; then 1024 px | Email has no pin control and is not pinned; Waktu keeps its pin control; at 1024 px Email is in the pop-in line | pin controls only "Atur pin Waktu", "Atur pin Deskripsi"; no `data-pin-side`; storage rewritten to `{"start":[],"end":[]}`; at 1024 px Email in the pop-in line | PASS | `runs/bb-activity.json` → `ac16_1440`, `ac3_1024` |

### Density before and after (N5)

Row height is the mean of the data rows (pop-in rows excluded) with the long-text rows; the header row is 45 px everywhere (41 px in Penugasan). Before = 2026-12-24 baseline (short text, 10 and 11 px).

| Table | Row before (1280 px) | Row after 768 / 1024 / 1280 px | Full-mode minimum before → after |
|---|---|---|---|
| Kategori | 53 | 55 / 55 / 54 | 619 → 557 |
| Hari Libur | 53 | 89 / 89 / 53 (one 100-character name) | 681 → 371 |
| Departemen | 57 | 62 / 62 / 57 | 431 → 446 |
| Log Aktivitas | 46 | 41 / 41 / 45 | 642 → 467 |
| Tiket Saya | 99 | 92 / 92 / 112 (120-character titles) | 842 → 871 |
| Antrean Saya "Aktif" | 90 | table hidden / 194 / 112 | 675 → 656 |
| Antrean Saya "Perlu Ditutup" | – | table hidden / 85 / 89 | – → 772 |
| Penugasan "Sudah Ditugaskan" | 65 | table hidden / 115 / 87 | thresholds 835 and 1100 unchanged; 946 measured |

"Table hidden" at 768 px: these screens show object-cell cards below `lg` (unchanged). Text is now 12 px in every table header and cell. Rows grow only where the long-text rows wrap; with the short baseline text, row height stays within a few pixels.

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1, AC1–AC7 | `apps/web/src/components/ui/table/data.tsx:137`; thresholds `features/category/components/index.tsx:22` (700), `features/activity-log/components/index.tsx:19` (700), `features/ticket/components/index.tsx:21` (900), `features/ticket/work/components/worklist/worklist-rows.tsx:25,27` (708, 824), `features/ticket/components/queue/queue-rows.tsx:30,32` (835, 1100) | container below the threshold → pop-in; at or above → full mode; width 0 (first render) → pop-in | `data-table-pop-in.test.tsx` "moves low-priority columns into ordered description pairs until the table is wide enough"; `category-page.test.tsx` "shows Urutan in the pop-in line at a 668 px container (AC4, D4)"; `activity-log-page.test.tsx` "shows Aktivitas and Email in the pop-in line at a 668 px container (AC3, D4)", "shows every column in the header in a wide table" | PASS | CDP: no sideways scroll in 36 measures |
| WB2 | BR2 | `data.tsx:251-263` (`meta.popIn` → `popInColumnIds` → grid visibility); column files of Kategori, Log Aktivitas, Tiket Saya, Antrean Saya | pop-in column hidden in the grid only while pop-in is on; shown as a `dt`/`dd` pair when its value is not empty | `ticket-list.test.tsx` "moves Jenis, Prioritas, and Diperbarui into the pop-in line"; `worklist.test.tsx` "keeps the core columns and renders valid pop-in pairs on Perlu Ditutup"; `category-page.test.tsx` "shows Urutan on one pop-in line without a pin control" | PASS | L239: `dl > div` holds only `dt` and `dd` (worklist test) |
| WB3 | BR3, AC8, AC9 | `data-table-grid.tsx:105` (cell `text-xs`), `:270` (header `text-xs font-bold uppercase tracking-wider`), `:126` (pop-in `td` `text-xs`) | every header, cell, and pop-in cell | `data-table-grid.test.tsx` "uses 12 px text for headers, data cells, and pop-in cells" | PASS | badges and pills unchanged (Q7) |
| WB4 | BR4, AC10, AC11 | `data-table-grid.tsx:110-111` (cell `text-right`, `tabular-nums`), `:294` (header `justify-end`), `:131` (pop-in `tabular-nums`) | `meta.date` true → right with tabular figures; absent (Hari Libur Tanggal) → left | `data-table-pop-in.test.tsx` (date column, `dd.tabular-nums`); `holiday-page.test.tsx` "uses standard-sized holiday headers and lets the name and left-aligned date wrap" | PASS | |
| WB5 | BR5, AC12 | `features/category/components/table/columns.tsx:28` (`align: "end"`) | header and cells right | `category-page.test.tsx` "aligns the Urutan header and cells to the right in full mode" | PASS | |
| WB6 | BR6, AC13 | `components/ui/table/column-pin-control.tsx:22,39,58,64` (Tooltip, focus-return mark, outside-dismissal flag) | focus → tooltip; pin/unpin remount and Escape → focus back, tooltip closed; outside dismissal → next focus shows the tooltip | `data-table-grid.test.tsx` "shows the pin tooltip on focus and updates its text after pinning", "keeps the tooltip closed on focus return after pinning and Escape", "restores focus after pin $side and unpin with reordering, then shows the tooltip on $interaction", "shows the pin tooltip when focus returns after an outside dismissal" | PASS | L241, L242 |
| WB7 | BR7, AC14 | `components/ui/table/column-settings.tsx:90` (`columnVisibility[columnId] !== false`) | user visibility, not grid visibility | `column-settings.test.tsx` "toggles user visibility for a column in the pop-in line" | PASS | |
| WB8 | BR8, AC15 | no change to services, queries, routes, search schemas, or `@ticketing/shared` (`git diff 4c3717e7..HEAD -- packages apps/api apps/web/src/app` is empty) | URL state and data unchanged | existing route and list tests (`test:ui` 820, `test:logic` 857) | PASS | `check-parity --strict` 0 |
| WB9 | BR9, AC16 | `data.tsx:255-256` (pinnable ids exclude pop-in ids before `normalizePinning`); `data-table-grid.tsx:310` (no `ColumnPinControl` for `meta.popIn`) | saved pin on a pop-in column dropped and the cleaned pins written back | `data-table-pop-in.test.tsx` "drops a saved pin for a pop-in column on first render" | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| fe | `docs/reviews/2026-12-24-fiori-data-table-fe-security.md` | 0 in this diff. FE-01 (medium, FS11, activity-log email filter in the URL) and FE-02 (low, FF08, cleanup without a separate confirmation) exist unchanged at the base 4c3717e7 and are deferred to follow-ups (FE-01 needs an API change, BR8) | PASS |

`bun run check:security` at `ff9731a1`: `security-quality: PASS (53 changed files, 1 security scope(s))`.

CODE review (another model family): `agy:gemini-4-neon-high`. Track: round 2 APPROVED (`docs/reviews/2026-12-24-fiori-data-table-code-track-r2.md`). Branch: round 1 APPROVED with 7 low fixed (`docs/reviews/2026-12-24-fiori-data-table-code-branch-r1.md`). Round 2 on the delta (QA D4 fix `b2b0d956`, the branch r1 fixes, lesson L243) APPROVED at `88efdf0e` with 3 low: R2-F1 and R2-F2 fixed, R2-F3 deferred (`docs/reviews/2026-12-24-fiori-data-table-code-branch-r2.md`). QA final review: round 1 APPROVED at `88efdf0e`, round 2 APPROVED at `29ffa079` (`docs/reviews/2026-12-24-fiori-data-table-qa-final-r1.md`, `-r2.md`).

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | BB3, BB4 (first pass) | Kategori and Log Aktivitas thresholds (632, 654) sat under the 668 px container at 768 and 1024 px, so the tables stayed in full mode and AC3, AC4, AC14, and AC16 failed. User decision D4: both thresholds 700 | FE | fixed in `b2b0d956` (merged `94f2e51f`); lesson L243 |
| Q2 | low | Environment | AC6 names a 300-character activity description; the column holds 255 characters (`logging_activities.description` `VarChar(255)`). Tested with 255 | SA | accepted: AC6 text exceeds the schema; no code change |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-25. Black box sign-off (solo mode): n/a (team mode).
