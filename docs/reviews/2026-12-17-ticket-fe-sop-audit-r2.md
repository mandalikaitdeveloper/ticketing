# FE SOP audit r2 — final fixes before the FE PR (dispatch 14)

Base: `702b018` (main `e05950a` merged into `feature/ticket-fe`, clean). Round 1 is `2026-12-17-ticket-fe-sop-audit-r1.md`; this record closes its three open items and the QA r3 findings. Branch `feature/ticket-fe`.
Author: Claude Code (Sonnet 5.5), FE position. Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only.

## 1. Merge of main (#160)

`gate` (0 error, 0 warn; 117 files, 744 logic tests) and `test:ui` (72 files, 617 tests) passed on `702b018` with no change. No FE test or code pinned the old shared messages: `grep` finds no "Kategori tidak valid" and no "Isi balasan" as a pinned empty-choice message. The tests that read "Isi balasan wajib diisi" read the new shared label text and pass. Nothing to update.

## 2. Fixes

| Item | Cause | Fix | Test (failed on an assertion first) |
|---|---|---|---|
| R3-1 `/holiday?year=1900`, `?year=99999` opened the error page | The year passes the shared schema (an integer). The API serves the previous, the current, and the next two years and answers 422 for another one. The loader let the 422 reach the error page | The loader redirects to `/holiday` without a year when the list fails with 422 and a year is in the URL. The server then answers the current year. Another failure, and a 422 without a year, still reach the error page (no loop) | `holiday-route.test.ts`: two years, plus the two guard cases. The browser clock is not used: the server window is the authority |
| R3-2 tab of `/ticket/abc` said "TKT-abc" | `head` read the raw param before the parse failure | `head` titles a bad number "Halaman Tidak Ditemukan" (`NOT_FOUND_TITLE` in `lib/page-head.ts`) | `ticket-route.test.ts`: `/ticket/abc`, `/0`, `/1e3` give the not-found title and never `TKT-`; a good number keeps `TKT-1087` |
| R3-3 arrow keys on Jenis Permintaan | Not a defect: Radix `RadioGroup` already moves and selects | none; four tests lock it (ArrowDown, ArrowRight, ArrowUp, ArrowLeft move focus and `aria-checked`) | `ticket-create-page.test.tsx`. Sensitivity proved once: an `onFocus` `preventDefault` in `radio-group.tsx` made all four fail; reverted |
| DS-F06 sticky header and footers | The shell scrolls `<main class="flex-1 overflow-auto p-4 md:p-6">`; the header and footers scrolled with the page | detail header `sticky top-0 z-10 bg-background`; create footer `sticky bottom-0 z-10 bg-background`; target-default footer `sticky bottom-0 z-10 bg-card`. They are the only page forms: the other forms are dialogs | class-contract tests in `work-detail`, `ticket-create-page`, `target-default-page`. jsdom has no layout: the orchestrator runs a browser check |

## 3. Decisions recorded, no code

- **DS-F02, Antrean Saya filter row.** Row added to `docs/DESIGN.md` → Known Deviations. `docs/modules/ticket/work/ui.md` → Antrean Saya names the deviation and cites the approval: README BR2, user answer Q3 and D3. The ui.md empty-state rows and the "Muat Ulang" wireframe label now match the code of dispatch 13.
- **`bun audit`, minimatch.** The two moderate advisories (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4) are the accepted risk of #153: `docs/plans/2026-12-17-minimatch-advisory.md` → Accepted risk. Scope: dev tools only (`archunit`, `ts-morph`; no product source imports them). No safe override exists: `minimatch` 11 breaks `archunit@2.5.4` (`minimatch.makeRe is not a function`). Revisit when `archunit` releases a `minimatch` `^11` range. This closes open item 2 of r1.

## 4. Review

| Slice | Files | Verdict |
|---|---|---|
| S4 round 2 (skipToken assertion) | `person.queries.test.ts`, `person.queries.ts` | APPROVED |
| S5 (R3-1, R3-2) | holiday route + test, `$number.tsx`, `page-head.ts`, `ticket-route.test.ts` | APPROVED |
| S6 (DS-F06, R3-3) | detail page, create page, target-default component, three tests | APPROVED (it read the shell, `dialog.tsx`, and `popover.tsx`: overlays use `z-50`, above the sticky `z-10`) |
| S7 (docs) | `DESIGN.md` row, work `ui.md` | APPROVED |

The first S4 run was BLOCKED because I gave it an empty diff (the test change sits in `8e90aa7`, not in the delta). I reran it with the right diff.

## 5. Limits

- Sticky layout is not provable in jsdom. Open points for the browser check: the header stays under the topbar without a gap above it (the shell adds `p-4 md:p-6` around `<main>` content), and the create footer does not hide the last field on a 375 px screen.
- R3-1 depends on the 422 status of the API for a refused year (`ValidationError` default). A change of that status would turn the redirect off and show the error page again; the test pins 422.
- DS-F02 stays a deviation, not a fix. The user decides if the filters ever go.

## 6. Candidate lessons

- A route `head` that reads a param runs before the param parse: derive the title from the parsed value, or give the bad value its own title.
- A loader that gets a value the API refuses should drop that value and redirect, not render the error page, when the value came from the URL.
- A review spec needs the diff of the commit that holds the change. Compute the diff range from `git log -- <file>`, not from the delta of the current dispatch.
