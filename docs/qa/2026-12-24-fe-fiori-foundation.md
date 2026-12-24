# QA: FE Fiori foundation

Date: 2026-12-24 · Branch: `feature/fe-fiori-foundation` · Plan: [2026-12-24-fe-fiori-foundation](../plans/2026-12-24-fe-fiori-foundation.md)
Modules: platform change, no module folder. ADR: [0028](../architecture/0028-responsive-fiori-merge.md). Label rows: [category](../modules/category/ui.md), [department](../modules/department/ui.md), [holiday](../modules/holiday/ui.md), [ticket](../modules/ticket/ui.md)
Head commit: `b6594227`, the branch head that this report checks (code head `78f6115b`; the commits after it change only docs and review records). The report commit itself comes after it · Team mode: team · QA holder: Mikael Aditya N
Result: PASS · Sign-off: Mikael Aditya N, 2026-12-24

## Environment

- API: `localhost:4000` (main checkout, `bun src/server.ts`) · Web: `localhost:4001` (`vite dev` in the fe worktree at `0f8a776d`; `git diff 0f8a776d..b6594227 -- apps/ packages/` is empty) · Database: `ticketing_uiaudit` (scratch, 11 seeded tickets; never the development or production database) · Redis 6390 db 13
- Accounts per role: IT Admin "Dewi Admin IT" (admin preset); requester "Rina Pemohon" (requester preset); IT Staff "Andi Staf IT" for the earlier visual check. Sessions minted with a scratch script; the browser got only the `TICKETING-REFRESH-TOKEN` cookie. The real ERP login is not exercised.
- Tools: the `sap-fiori` inspector (`inspect.mjs`, Chromium) at 390, 768, and 1280 px with the keyboard tab walk on (`/tmp/fe-fiori/vis/qa.sh`). Evidence: `.design-board/fe-fiori-foundation-qa/` (inspector reports and screenshots, gitignored), and the visual check in `.design-board/fe-fiori-foundation-visual-2026-12-24/`.
- Run: the final pass ran on 2026-12-24 at the head above (report labels `f-*`).

## Black box

Cases from AC1–AC23 of the plan (`## Discovery` → Acceptance criteria). "Inspector" means the `sap-fiori` inspector at 390, 768, and 1280 px. WCAG 1.4.3 exempts disabled controls.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | AC1 | main | Requester opens `/ticket/new`; run the inspector | No `field-boundary` FAIL | No `field-boundary` finding. 2 `contrast` FAIL are on the disabled "Pilih kategori" and "Buat Tiket" (no type chosen, so no category); exempt | PASS | `pemohon/report-f-new.md`, `page-f-new-1280.png` |
| BB2 | AC2 | main | Tab through `/ticket`, `/ticket/assignment`, the menu search, and five dialogs | Each focused control shows a 2px ring of at least 3:1 | No `focus-visible` FAIL on the 11 changed screens. `--ring` `#558DB0`: 3.61:1 on card, 3.38:1 on background, 3.13:1 on muted (N5) | PASS | `admin/report-f-assignment.md`, `report-f-menu-search.md`, `report-f-t5-reject.md` |
| BB3 | AC2 | negative (code reading) | No pointer click was run. Read the button focus classes instead | No ring on a pointer click | `button.tsx:17` sets the ring only on `focus-visible`. Browsers do not match `focus-visible` after a pointer click on a button | PASS | `apps/web/src/components/ui/button.tsx:17` |
| BB4 | AC3 | main | Admin opens `/ticket/assignment?view=unassigned&status=rejected` and `?view=assigned`; run the inspector | The "Ditolak" pill (TKT-6) and the "Lewat target" pill (TKT-10) reach at least 4.5:1 | No `contrast` FAIL on either view | PASS | `admin/report-f-pill-rejected.md`, `report-f-pill-late.md`, `page-f-pill-*-1280.png` |
| BB5 | AC4 | main | Run the inspector on the shell at 390, 768, and 1280 px | No sidebar or account-menu contrast FAIL | No `contrast` FAIL in the shell on any `f-*` report | PASS | `admin/report-f-list.md`, `report-f-notfound.md` |
| BB6 | AC5 | main | `curl -s localhost:4001/ticket/new` | `<html lang="id">` | `<html lang="id" class="overflow-hidden" …>` | PASS | `apps/web/src/app/__root.tsx:50` |
| BB7 | AC6 | main | Open `/ticket/new` and the ticket edit dialog | One label style, sentence case ("Jenis permintaan") | Both use the same `*Form` label: "Judul", "Jenis permintaan", "Kategori", "Deskripsi" | PASS | `page-f-new-1280.png`; `.design-board/fe-fiori-foundation-visual-2026-12-24/pemohon/page-t7-edit-1280.png` |
| BB8 | AC7 | main | Render a label in a `*Form` wrapper | No `uppercase`, no `tracking-` | UI test passes | PASS | `form-wrapper.test.tsx` → "renders a sentence-case label without tracking overrides" |
| BB9 | AC8 | main | Admin opens "Ubah Penugasan" on TKT-1 and "Tugaskan" on TKT-5 | PIC, "Pendamping", "Tanggal selesai", and the time field are white and 40px | All four fields are white, one height | PASS | `page-f-t1-change-1280.png`, `page-f-t5-assign-1280.png` |
| BB10 | AC9 | main | Open the reject dialog at 390 px | It fills the viewport | Full screen; footer at the bottom | PASS | `page-f-t5-reject-390.png`; `dialog-full-screen.test.tsx` |
| BB11 | AC10 | boundary | Requester opens "Batalkan Tiket" at 390 px | `ConfirmDialog` stays a centered card | Centered card | PASS | `pemohon/page-f-t7-cancel-390.png`; `dialog-full-screen.test.tsx` → "keeps confirmation dialogs centered" |
| BB12 | AC11 | negative | Type a reason, then click outside | Dialog stays open with the text | UI test passes | PASS | `reject-dialog.test.tsx` → "keeps dirty text on outside interaction" |
| BB13 | AC12 | main | Type a reason, press Escape; choose "Batal", then "Buang" | "Buang isian?" shows; "Batal" keeps the text; "Buang" closes both | UI test passes; visual check showed the question | PASS | `reject-dialog.test.tsx` → "asks before discarding dirty text and keeps it on Batal"; `staf/page-t1-discard-1280.png` (visual check) |
| BB14 | AC13 | boundary | Press Escape with no text | Closes with no question | UI test passes | PASS | `reject-dialog.test.tsx` → "closes a clean dialog on Escape without asking" |
| BB15 | AC14 | main | Open `/ticket/new`, "Tambah Kategori", and "Tambah Hari Libur" | Submit uses the default primary | "Buat Tiket", "Tambah", "Tambah" are blue primary, not green | PASS | `page-f-new-1280.png`, `page-f-category-add-1280.png`, `page-f-holiday-add-390.png` |
| BB16 | AC15 | main | Own resolved ticket; person with the reopen key and an IT close key | Exactly one primary | Logic test passes | PASS | `work-actions.test.ts` → "keeps only the first primary for a resolved ticket with reopen and close permissions" |
| BB17 | AC16 | main | Read the four deferred findings; run `bun run check:workflow` | Each fixed; exit 0 | DS-F02 split (`docs/design.rules.json`); ADR 0028 label "page actions in the header, finishing actions in the footer"; `review-loop.md` sentence split; `branch-finish/SKILL.md:67` "four repo checks … CI runs checks 1, 2, and 4". `check:workflow`: 0 error | PASS | `/tmp/fe-fiori/final/10-workflow.log` |
| BB18 | AC17 | main | Admin opens "Tambah Kategori" | Label "Nama kategori" | "Nama kategori" | PASS | `page-f-category-add-1280.png`; `category-page.test.tsx` |
| BB19 | AC18 | main | Open "Ubah Penugasan" and "Tugaskan" | "Simpan" is `success`; "Tugaskan" and "Alihkan" are default primary | "Simpan" green; "Tugaskan" blue; UI test passes | PASS | `page-f-t1-change-1280.png`, `page-f-t5-assign-1280.png`; `assignment-dialog.test.tsx` → "AC18: uses the success variant to save and the primary variant to transfer" |
| BB20 | AC19 | main | Run the inspector on the topbar avatar | Initials at least 4.5:1 | No `contrast` FAIL on the avatar | PASS | `admin/report-f-list.md` |
| BB21 | AC20 | boundary | Run the inspector on the reject textarea and the queue search at 390 px | No `input-font` WARN | No `input-font` finding on any `f-*` report | PASS | `admin/report-f-t5-reject.md`, `report-f-assignment.md` |
| BB22 | AC21 | boundary | At 390 px measure every visible topbar `button` and `a`; run the inspector | Each target 44px or more; each icon control has a `Tooltip` | `--setup` asserted at least 3 controls, none below 44 × 44 (exit 0). `icon-tooltip` names no shell control | PASS | `admin/report-f-topbar.md`, `report-f-list.md` |
| BB23 | AC22 | main | Read the collapsed rail with a screen reader name query | Account chip "Akun"; menu item named by its title | UI tests pass | PASS | `sidebar.test.tsx` → "names the collapsed account chip Akun"; `sidebar-nav.test.tsx` → "names a collapsed link without a counter without a title attribute" |
| BB24 | AC23 | main | Open "Cari menu"; open an unknown URL | Hint names Ticketing menus; the 404 offers "Ke Halaman Utama" as a `Button` link to `/` | Hint "Ketik nama menu, misalnya tiket atau kalender."; 404 shows the button. Inspector: 0 FAIL on both | PASS | `page-f-menu-search-1280.png`, `page-f-notfound-390.png` |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | BR1 | `apps/web/src/styles.css:70` | `--input` `#5f8ba9` | `palette.arch.test.ts` → "defines the approved blue palette and uses Poppins for every font role" | PASS | Value per N5 |
| WB2 | BR2 | `apps/web/src/styles.css:71`; `button.tsx:17`; `tabs.tsx` | `--ring` `#558db0`; ring on `focus-visible` only | same palette test; QA Q1 recheck | PASS | |
| WB3 | BR3 | `apps/web/src/styles.css:67` | `--destructive-text` `#b23528` | same palette test | PASS | |
| WB4 | BR4 | `apps/web/src/styles.css:75`; `components/layout/**`; `menu-search.tsx` | `--sidebar-accent` `#82acc5`; selected context `text-accent-foreground` | same palette test; BB5, BB20; Q2 recheck `admin/report-f-menu-search.md` | PASS | Q2 fixed at `menu-search.tsx:107` |
| WB5 | BR5 | `apps/web/src/app/__root.tsx:50` | `lang="id"` | `palette.arch.test.ts:62` → "defines the approved blue palette and uses Poppins for every font role"; BB6 (`curl`) | PASS | |
| WB6 | BR6 | `apps/web/src/components/ui/form/form-label.tsx:7` | One label class, no `uppercase` or `tracking-` | `form-wrapper.test.tsx` → "renders a sentence-case label without tracking overrides"; `category-page.test.tsx`; `holiday-page.test.tsx` | PASS | |
| WB7 | BR7 | `form/date-picker.tsx:77`, `:214–215`; `form/multi.select.tsx:126` | Form `h-10 bg-card`; filter `h-9`, `bg-card` when not active | BB9 (visual) | PASS | Presentation only. The plan (T9, AC8) sets visual evidence; testing policy: presentation-only UI needs no new test |
| WB8 | BR8 | `apps/web/src/components/ui/dialog.tsx:44–96` | `fullScreenBelowSm` on and off; `ConfirmDialog` never sets it | `dialog-full-screen.test.tsx` (3 tests) | PASS | 16 form dialogs opt in |
| WB9 | BR9 | `components/ui/dialog/use-discard-guard.tsx:8`; four free-text dialogs | dirty and clean; Escape, X, "Batal", outside; `busy` | `reject-dialog.test.tsx` (3 tests); `text-dialogs.test.tsx` (2); `confirm-dialogs.test.tsx` (2); `ticket-edit-cancel-dialogs.test.tsx` (1) | PASS | |
| WB10 | BR10 | `features/ticket/work/work-actions.ts:64–77`; `assignment-dialog.tsx:371` | At most one primary; "Simpan" alone is `success` | `work-actions.test.ts` → "keeps only the first primary…"; `assignment-dialog.test.tsx` AC18 | PASS | `rg 'variant="success"'` hits only save buttons |
| WB11 | BR11 | `docs/DESIGN.md`, `docs/design.rules.json`, ADR 0028, `review-loop.md`, `branch-finish/SKILL.md:67` | Four doc fixes | `bun run check:workflow` exit 0 | PASS | Docs only |
| WB12 | BR12 | `components/ui/input.tsx:11`; `textarea.tsx:10` | `text-base`, `lg:text-sm` | BB21 (inspector, no `input-font` WARN) | PASS | Presentation only. The plan (T8) sets visual evidence; testing policy: presentation-only UI needs no new test |
| WB13 | BR13 | `components/layout/topbar.tsx:40–95`; `sidebar.tsx:42` | `Tooltip`, `aria-label`, 44px below `lg` | `sidebar.test.tsx`; `sidebar-nav.test.tsx`; BB22 | PASS | |
| WB14 | BR14 | `components/layout/menu-search.tsx:90`; `router.tsx:23` | Ticketing hint; 404 `Button` link | BB24 (visual) | PASS | Wording only. The plan (T7) sets visual evidence; testing policy: presentation-only UI needs no new test |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| fe | `docs/reviews/2026-12-24-fe-fiori-foundation-fe-security.md` | 0 | PASS |

`bun run check:security -- --base "$(bun scripts/branch-base.ts --merge-base)" --head HEAD` at `b6594227`: `security-quality: PASS (111 changed files, 1 security scope(s))`.

CODE review (another model family): track `agy:gemini-4-neon-high`, round 2, APPROVED ([code fe r2](../reviews/2026-12-24-fe-fiori-foundation-code-fe-r2.md)). Whole branch: round 3, APPROVED at `a72b401c` ([code branch r3](../reviews/2026-12-24-fe-fiori-foundation-code-branch-r3.md)); `codex:gpt-6.2-sol` for the Claude-written files, `agy:gemini-4-neon-high` for the Codex-written files.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | medium | BB2 (pre-check at `f51a4801`) | `TabsContent` takes keyboard focus with no visible change (`tabs.tsx:47`, WCAG 2.4.7) | FE | fixed in `78f6115b` |
| Q2 | medium | BB5 (pre-check at `f51a4801`) | Selected "Cari menu" context line `text-muted-foreground` on `bg-accent` 3.92:1 (`menu-search.tsx:107`, WCAG 1.4.3) | FE | fixed in `78f6115b` (7.80:1) |

Observations outside this change (no commit of this branch touches these files):

- O1: `/ticket/dashboard`. The tab walk finds 5 focusable chart `svg` elements with no visible focus (WCAG 2.4.7). The inspector also measures "Muat Ulang" at 3.04:1; the cause is not checked. `features/ticket/dashboard/` has no commit on this branch. Evidence: `admin/report-f-dashboard.md`. Follow-up: the Dasbor IT Fiori branch.
- O2: `/ticket/assignment?view=assigned` at 1280 px. The pinned "Aksi" column covers the "Target" column, so its pin buttons take focus out of view (WCAG 2.4.11). `components/ui/table/` has no commit on this branch. Follow-up: the DataTable Fiori branch.
- O3: touch targets below 44px on content controls (filters, "Buat Tiket", dialog "Batal") below `lg`. BR13 covers shell controls only. The inspector rates it a design target, not a WCAG failure.

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-24.
