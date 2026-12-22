# QA: Dasbor IT layout and charts

Date: 2026-12-22 · Branch: `feature/it-dashboard-layout` · Plan: [2026-12-22-it-dashboard-layout](../plans/2026-12-22-it-dashboard-layout.md)
Modules: [ticket/dashboard](../modules/ticket/dashboard/README.md), [ticket/summary](../modules/ticket/summary/README.md)
Head commit: `4795d73a`, the branch head that this report checks (code head `ecded199`; the commits after it change only docs and review records). The report commit itself comes after it · Team mode: team · QA holder: Mikael Aditya N
Result: PASS · Sign-off: Mikael Aditya N, 2026-12-22

## Environment

- API: `localhost:4100` · Web: `localhost:4101` (`vite dev`, worktree code at `ecded199`) · Database: `ticketing_itdash` (scratch, 37 seeded tickets; never the development or production database) · Redis 6390 db 6
- Accounts per role: IT Admin "Rina Admin IT" (`dashboard:read`, `ticket:read-all`, …); 4 IT Staff (`ticket:work`); 1 requester. Sessions minted with `startSession` from a scratch script; the browser got only the `TICKETING-REFRESH-TOKEN` cookie. The real ERP login is not exercised.
- Tools: Playwright (Chromium) scripts `/tmp/itdash/shot.py` and `/tmp/itdash/qa.py`; screenshots in `/tmp/itdash/`, never committed.

## Black box

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC28 | main | Open `/ticket/dashboard` at 1440×1700 as IT Admin | Tiles Lewat Target, Tiket Terbuka, Rata-rata Respons Pertama, Rata-rata Waktu Selesai; then Lewat Target list and Beban Kerja Staf; then 4 charts | Section labels in this order: LEWAT TARGET, TIKET TERBUKA, Rata-rata Respons Pertama, RATA-RATA WAKTU SELESAI, Lewat Target, Beban Kerja Staf, Jumlah per Status, Jumlah per Prioritas, Jumlah per Kategori, Waktu Selesai per Prioritas | PASS | `after-desktop.png`, qa.py output |
| BB2 | AC29 | main | Open the page at 390 px | Blocks stack in the BR16 order, tiles first; labels whole | Stack order as BR16; labels whole; "Nonaktif" badge under the label | PASS | `after-mobile.png`, `after-mobile-charts.png` |
| BB3 | AC30 | main | Read Jumlah per Status on the seed data (7, 11, 3, 6, 7, 2, 1) | Total 37; Diproses bar fills the bar area; each row shows label and number | Total 37; Diproses longest; 7 rows with numbers | PASS | `after-desktop.png` |
| BB4 | AC32 | boundary | Read Waktu Selesai per Prioritas (Tinggi 6 jam, Sedang 20 jam, Rendah 2 hari 2 jam) | Rendah longest bar; value text on one line | Rendah longest; "2 hari 2 jam (3 tiket)" on one line | PASS | `after-desktop.png` |
| BB5 | AC33 | main | Read the workload chart | Stacked bar "Dalam target" + "Lewat target", text "<open> terbuka · <late> lewat target", order of BR7 | Budi 6 · 3, Citra 5 · 0, Dimas 4 · 4, Eka 2 · 0 (seed data at run time); bars split blue and red; legend shown | PASS | `after-desktop.png` |
| BB6 | AC34 | main | Read the tile Lewat Target with 7 late tickets | Value in the destructive color | "7", class `text-destructive` | PASS | qa.py output |
| BB7 | AC35 | main | Click "Dimas Pratama" in the workload chart | Queue `/ticket/assignment?view=assigned&assignee_id=<id>` opens | `/ticket/assignment?view=assigned&assignee_id=1e4aee4a-…&page=1&take=20` | PASS | `qa-ac35.png` |
| BB8 | AC36 | main | Read the tile Tiket Terbuka | Sum of open counts and the IT Staff count | "17", "4 Staf IT" (6+5+4+2) | PASS | qa.py output |
| BB9 | BR17 | a11y | Hover row 6 of Jumlah per Kategori | Tooltip with the full label and the value | "Akun dan akses / Jumlah / 4" | PASS | `qa-tooltip.png` |
| BB10 | BR16 | a11y | Press Tab 30 times from the top bar | Every link of the late list, "Lihat antrean", and each staff name takes focus | 5 ticket links, "Lihat antrean", 4 staff links in order; then 6 chart surfaces (Recharts `accessibilityLayer`) and the shell | PASS | qa.py output |
| BB11 | AC31, AC34 (0) | boundary | Zero data | 7 rows of 0, no bar; Lewat Target 0 in the foreground color | Not run in the browser (seed has data); covered by UI tests: `dashboard-page.test.tsx:200` "shows 7 rows of 0 and Total 0 without NaN (AC31, AC15)" (asserts "Total 0", 7 list items ending ": 0", no "NaN") and `:106` (AC34, the value 0 has `text-foreground` and no `text-destructive`) | PASS (UI test) | `dashboard-page.test.tsx` |

Page errors during the runs: none.

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR16 | `apps/web/src/features/ticket/dashboard/components/dashboard-page.tsx:12` | band order and grids | `dashboard-page.test.tsx` → "shows the header, the four KPI tiles, the late list and workload, then the four charts in order (AC28)" | PASS | |
| WB2 | BR17 | `apps/web/src/features/ticket/dashboard/dashboard.charts.ts:27` (`axisMax`), `:29`–`:67` | largest value; 0 and no data give no bar | `dashboard.charts.test.ts` → status rows (AC30, AC31), resolution rows (AC32, BR17) | PASS | |
| WB3 | BR17 | `apps/web/src/features/ticket/dashboard/components/rows-bar-chart.tsx:17` | label, bar, value columns; sr-only text | `dashboard-page.test.tsx` → count charts (AC30, AC31, AC16, AC17, AC24, AC32) | PASS | |
| WB4 | BR18 | `apps/web/src/features/ticket/dashboard/dashboard.charts.ts:56`, `components/workload-card.tsx:40` | in target = open − late; order kept; link with `assignee_id` | `dashboard.charts.test.ts` → workload rows (AC33); `dashboard-page.test.tsx` → "links each name … (AC10, AC12, AC35)" | PASS | |
| WB5 | BR19 | `components/late-card.tsx:10`, `components/workload-card.tsx:18`, `components/resolution-tile.tsx:6` | destructive above 0; sum and hint; overall average | `dashboard-page.test.tsx` → KPI tiles (AC34, AC36, AC13, AC16) | PASS | |
| WB6 | States | `apps/web/src/features/ticket/summary/components/card-shell.tsx` | loading, error per card, reload | `dashboard-page.test.tsx` → states (skeleton, AC22, AC19) | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| fe | `docs/reviews/2026-12-22-it-dashboard-layout-fe-security.md` | 0 | PASS |

CODE review (another model family): `codex:gpt-6-luna` (medium), round 2, verdict APPROVED, records `docs/reviews/2026-12-22-it-dashboard-layout-code-r1.md` and `docs/reviews/2026-12-22-it-dashboard-layout-code-r2.md`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | visual check | Chart band too narrow at 4 columns: labels truncated, value text wrapped, bars short | FE | fixed in `333a738a` |
| Q2 | low | visual check | Inactive category label broke inside a word on a phone | FE | fixed in `ecded199` |
| Q3 | low | build | Client dashboard chunk is 404 kB (115.6 kB gzip) with Recharts; the route loads it on demand | – | accepted (user chose Recharts, Q16) |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-22.
