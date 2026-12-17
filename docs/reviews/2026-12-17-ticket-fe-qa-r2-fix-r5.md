# CODE review r5 — Indonesian default texts and the required messages of the assignment dialog (dispatch 12)

Reviewed commits: round 1 on `f23e1eb`, round 2 on `d1a5326`+`9a56275`, round 3 on `7301a02`. Delta base `7488d6f` (the end of r4). Branch `feature/ticket-fe`, local only (the push stays on hold).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only.
Author: Claude Code (Sonnet 5.5). FE position.
Which rows bind (L199): DS-W02 (Indonesian wording, case rules), DS-O04 (a field message sits at the field and says how to fix the value), `docs/modules/ticket/assignment/ui.md` (assign: Staf IT, Prioritas, and the target are required; reassign: staff required; change priority: none).

## Finding A: English default texts in the shared components

Symptom (r4 open question): `SelectForm` showed "Select an option", "Search...", "No results found" when a screen passed no text.
Fix (`dcb2ff7`): all English defaults under `components/ui/` are Indonesian now.

| Component | Old | New |
|---|---|---|
| `SelectForm`, `SelectFilter` placeholder | Select an option | Pilih salah satu |
| `SelectForm` search placeholder | Search... | Cari... |
| `SelectForm`, `MultiSelectForm` empty | No results found | Tidak ada hasil |
| `CommandDialog` title, description | English | Palet Perintah, Cari perintah yang akan dijalankan |
| `MonthRangePicker` | English | Pilih Rentang Bulan |
| `InputForm` password toggle | English | Sembunyikan kata sandi, Tampilkan kata sandi |
| `PrintReport` default subtitle | English | Laporan Data |

Choice to report: I wrote "Cari..." (three dots) and not "Cari…" (one ellipsis character). The existing strings use three dots, and DS-W02 allows an ellipsis for wait text only. The orchestrator wrote "Cari…". Change it if the orchestrator wants the one-character form.

Guard (`accessible-text.test.ts`): a phrase list, and a case-insensitive scanner `englishTexts` over text props, default assignments, and `CommandEmpty`/`CommandItem` text (plain and in a JSX expression), with a self-test of the scanner.

## Finding B: N5, an empty Tugaskan submit showed one message

Root cause: (1) the staff rule was an object-level `.refine`. Zod 4 skips it when a field has a type error, and an empty `priority` is one. (2) The target was required only in `submit`, after the schema passed, and its message sat on Tanggal Target only.
Fix (`13b5844`, `ffac137`): `assignmentFieldsSchema({ needsStaff, requiresTarget })` gives each required field its own rule. Reassign and change priority keep their old rules.
Tests: the two N5 tests of `assignment-dialog.test.tsx` failed on an assertion (the staff message was missing) before the fix. A third test locks reassign. `assignment-form-required.test.ts` has 5 schema cases.

## Slices and verdicts

| Slice | Files | Round 1 | Round 2 | Round 3 |
|---|---|---|---|---|
| A | `select.tsx`, `multi.select.tsx`, `select.test.tsx`, `accessible-text.test.ts` | REVISE (1 medium) | REVISE (1 medium) | REVISE (1 medium, rejected) |
| B | `command.tsx`, `input.tsx`, `month-range-picker.tsx`, `print-report` | APPROVED | – | – |
| C | schema, dialog, two tests | REVISE (1 medium) | APPROVED on the field fix | – |

## Dispositions

- **A-F1 (medium, round 1): the guard is a case-sensitive exact phrase list. Accepted.** The scanner above replaced it.
- **C-F1 (medium, round 1): "Isi tanggal dan jam target yang valid." always sat on Tanggal Target, even when the time was bad. Accepted.** `changedTarget` now returns the failing field. Bad date and nonexistent date: "Isi tanggal target yang valid." on `target_date`. Bad time: "Isi jam target yang valid." on `target_time`. Past target: "Target harus lebih dari waktu sekarang." on `target_date`. `assignment-target-field.test.ts` has 6 cases, 4 failed on an assertion before the fix.
- **A-F1 (medium, round 2): the scanner missed JSX expression forms. Accepted** (`7301a02`): `placeholder={t("...")}` and `{'...'}` children, with self-tests.
- **A-F1 (medium, round 3): the scanner misses `<CommandItem>Select an option</CommandItem>`. Rejected.** `JSX_EMPTY` accepts words with spaces. A self-test with this exact line passes (`b4edf0c`). The reviewer did not run the test (it said so in Limitations). Round 4 was not run: the cap is 5, and the claim has a test as proof.

## Limits

- The scanner is a line-based regex check. A text that is built on several lines, or a text in a prop that is not in the list, can pass. The phrase list stays as a second net.
- English text that a screen passes as a prop (not a default) is out of scope of the guard.
- jsdom has no screen reader. The Indonesian texts of the command dialog and the password toggle have no browser check.

## Gates

`NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (0 error, 0 warn; 117 files, 743 logic tests pass), `bun run --cwd apps/web test:ui` (72 files, 613 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged; run on the code state before the last two test-only commits), `bun scripts/check-parity.ts --strict` (exit 0), `bun run check:security` (see the dispatch report).

## Candidate lessons

- A Zod 4 object-level `.refine` does not run when any field has a type error. A required rule that must show with the other messages belongs on its own field.
- A rule that is checked only in `submit`, after the schema passed, shows its message late and on one field. Put every "required" rule in the schema.
- A guard on English text needs case-insensitive matching and a self-test with variants. An exact phrase list misses "select an option".
- A reviewer claim about a regex needs a one-line test before an edit. Round 3 was a false positive that the test disproved.

## Orchestrator check of the rejected finding (round 3, A-F1)

The orchestrator ran `bun run --cwd apps/web vitest run src/test/lib/accessible-text.test.ts` on `7b22eb2`: 6 of 6 pass. Line 72 asserts `englishTexts("<CommandItem>Select an option</CommandItem>")` equals `["Select an option"]`. The rejection holds; no round 4 is needed.
