# Decisions on the 18 doc against code mismatches

Source: the table "Doc against built screen: code mismatches" of `docs/reviews/2026-12-17-ticket-fe-docs-r1.md`.
Decision rule (orchestrator, dispatch 5): items 1 to 4 of group A are code bugs (a failing test first). For every other mismatch, check `docs/DESIGN.md` (Screen Patterns, DS-W wording rules). If the code follows DESIGN.md, change the doc. If the code breaks DESIGN.md, change the code and its test.
The 15 mismatches that the author had not checked before were read in the code and in the doc again before the decision.
Fix commits are named in the last column. The review of this delta is in `docs/reviews/2026-12-17-ticket-fe-align-r1.md`.

| # | Mismatch | Decision | Reason | Where |
|---|---|---|---|---|
| 1 | Assignment dialog titles: doc "Tugaskan TKT-n", code "Tugaskan Tiket TKT-n" (also Alihkan, Ubah Prioritas dan Target) | doc | DS-W02: a title uses title case. Both texts comply. The code names the object like "Tolak Tiket" and "Batalkan Tiket" (DS-W01 keeps one verb form). No DESIGN rule is broken. | `assignment/ui.md` wireframes and flow |
| 2 | Ticket detail: number in a paragraph above the h1 | code | DS-F06 (one h1) and DS-F03 (the header shows the object code) with `ticket/ui.md`: the h1 holds the number and the title. | `ticket-detail-page.tsx`, test "has one h1…" |
| 3 | Category list: the empty text of "Nonaktif" shows on every tab | code | DS-G06 (each empty case has its own text) and DS-W05. `CATEGORY_EMPTY_TEXT` gives each tab its text. | `category.labels.ts`, `components/index.tsx`, test |
| 4 | Reject dialog title: doc "Tolak tiket TKT-n?", code "Tolak Tiket TKT-n?" | doc | DS-W04 asks the action as a question in the title. Its own example is "Hapus Rencana Replenishment RP-0012?" in title case. The code follows the example. | `assignment/ui.md` |
| 5a | Target field label: doc "Target Selesai"; code labels "Tanggal target" and "Jam target" | code | DS-W02: a field label uses title case. The two labels were sentence case. They are now "Tanggal Target" and "Jam Target". | `assignment-dialog.tsx`, `assignment-dialog.test.tsx` |
| 5b | Target field group: legend "Target Selesai (WIB)" and no helper "Waktu WIB. Usulan dihitung…"; load-failure text "Usulan tidak dapat dimuat. Isi target sendiri." | doc | No DESIGN rule asks for the helper. The legend already says the time zone. The texts follow DS-W03 (what happened, what to do). | `assignment/ui.md` |
| 6 | Staf IT field: doc "Memuat..." and "Staf IT tidak dapat dimuat. Coba lagi."; code spinner, text and a "Coba lagi" link button | doc | DS-W03: the message says what happened, and the link says what to do. DS-W02: an ellipsis marks wait text only; the select shows a spinner. | `assignment/ui.md` |
| 7 | Buat Tiket, Kategori field: same pair of texts | doc | Same reason as 6. | `ticket/ui.md` |
| 8 | Buat Tiket has a back link "Tiket Saya" that the doc does not list | doc | The detail page has the same link. A create page is an object page (DS-F03). The link breaks no rule. | `ticket/ui.md` |
| 9 | Key facts group: doc "Tiket", code "Informasi Tiket" | doc | DS-F03 names no group title. The code title avoids a second "Tiket" under the h1. | `ticket/ui.md`, `assignment/ui.md` |
| 10 | List filters: doc names "Status" and "Jenis Permintaan"; code shows "Semua status" and "Semua jenis permintaan" | doc | DS-W02: a placeholder and an option use sentence case. The text is the "all" option. DS-G01 asks no label. | `ticket/ui.md` |
| 11 | "Muat Ulang" busy on Dasbor IT: doc spinner, code "Memuat..." with the button disabled | doc | DS-M04 (a busy state covers the region that waits) and DS-W02 (the ellipsis marks wait text). | `dashboard/ui.md` |
| 12 | History row labels: work, automation, and reply docs against `TICKET_CHANGE_LABELS` | doc | DESIGN has no rule for a history value. The code has one source (`ticket.labels.ts`). The doc now cites it. Superseded by dispatch 6: the two title-case labels became sentence case and DS-W06 names the rule (`docs/reviews/2026-12-17-ticket-fe-labels-r1.md`). | `work/ui.md`, `automation/ui.md`, `reply/ui.md` |
| 13 | Reply composer helper text | doc | DS-W02: a description uses sentence case. Both texts comply. The code text also tells the user to drag a file. | `reply/ui.md` |
| 14 | Delete dialogs: order of the sentences and quotes | doc | DS-W04 asks a question in the title and gives the verb buttons. The description order is free. The code text is shorter without quotes. | `reply/ui.md` |
| 15 | Category dialogs: helper under the dialog title, not under the field | doc | DS-O04 puts only a validation message at the field. A helper has no placement rule. | `category/ui.md` |
| 16a | Holiday add dialog: the picker opens at the selected year | doc, then code | No DESIGN rule. The doc first said what the picker did. Dispatch 6 decided to build the behavior: `DatePickerForm` has an optional `defaultMonth`, and the add dialog passes `holidayPickerMonth(year)`. The doc says it again. | `holiday/ui.md`, `date-picker.tsx`, `holiday-add-dialog.tsx` |
| 16b | Holiday dialogs: focus starts in the first field | none | The tests show that focus lands on Tanggal Mulai and on the name field. The doc was right and the code is right. Tests added as a guard. | `holiday-page.test.tsx` |
| 17 | Department rename dialog: focus starts in the field | none | Same: the test shows focus on the field (Radix default). Test added as a guard. | `department-rename-dialog.test.tsx` |
| 18a | Calendar summary dialog: row label "Tiket" | doc | DS-W02 title case; no rule asks another label. | `it-calendar/ui.md` |
| 18b | "Buka Tiket" reloads the whole app | code | A plain anchor ignores the router (`navigation.md`: only router navigation). Now the router `Link`. Test marks the link. | `calendar-summary-dialog.tsx`, tests |

## Code fix commits

| Mismatch | Commit |
|---|---|
| 18b, "Buka Tiket" with router navigation | `2ebdf12` |
| 3, empty text per category tab | `9f768bc` |
| 2, one h1 with number and title | `4b29380` |
| 16b and 17, focus guard tests | `93f565e`, `821d4b8` |
| 5a, title case of the target labels | `72394b0` |

## Also fixed in this task

- `docs/modules/department/README.md` AC1 to AC3, AC4, AC5, and AC22 name the landing page of each key set and say that the Dashboard shows no role line.

## Candidate lessons

- A helper that a doc calls "provisional" or "illustrative" in a wireframe (the filter name, the helper under a field) is not a requirement. Decide by the DESIGN rule, not by the first wording.
- A dialog whose first field takes focus by the Radix default needs no `autoFocus`. A one-line test is cheaper than a debate.
- A test that looks up a heading by its exact text breaks when the number joins the h1. Look it up by level and the full name.
