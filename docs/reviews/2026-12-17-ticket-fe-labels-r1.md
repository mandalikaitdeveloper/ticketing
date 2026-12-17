# CODE and DESIGN review r1 — history label case and the date picker default month (dispatch 6)

Reviewed commit: 613d951 (the commit before the review fixes). Delta base `b75e80d`. Branch `feature/ticket-fe`.
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (roster answer of the dispatch).
Author: Claude Code (Sonnet 5.5). FE position, and SA for the docs of this task.
Which rows bind (L199): `docs/DESIGN.md` DS-W06 (new) for the labels; `docs/modules/holiday/ui.md` rows "Tanggal Mulai" and "Tanggal Selesai" for the picker.

## Decision 1: one case style for history labels

Count in `apps/web/src/features/ticket/ticket.labels.ts` (multi-word labels only; a one-word label has no case choice):

| Group | Sentence case | Title case |
|---|---|---|
| History labels (`TICKET_CHANGE_LABELS`) | 8 | 2 |
| Whole file (status, type, history, reply kind, target mark, tab) | 10 | 8 |

Sentence case is the majority in both counts, so the two title-case history labels changed: "Jenis dan kategori diubah" and "Prioritas dan target diubah". The 8 title-case labels outside the history group are statuses, types, a reply kind, and a tab. They are labels of DS-W02 and keep title case.
New rule `DS-W06` in `docs/DESIGN.md` and `docs/design.rules.json`: event and history labels use sentence case; a quoted button or status name keeps its case. The test "capitalizes only the first word of every history label" pins the rule. No test pinned the old text. The doc rows (`work`, `automation`, `reply`, `assignment` ui.md) already name `TICKET_CHANGE_LABELS`; the assignment row got the new texts.

## Decision 2: `defaultMonth` on `DatePickerForm`

`DatePickerForm` has an optional `defaultMonth`, passed to the calendar. The holiday add dialog passes `holidayPickerMonth(year)`: the first month of the selected year, or the current month for the current year. The end picker follows the month of the picked start date. The helper sits in `holiday-form.schema.ts` because `holiday.labels.ts` has a test that forbids `new Date(` there.

## Slices and verdicts (round 1)

| Slice | Files | Verdict |
|---|---|---|
| S1 | `ticket.labels.ts`, `ticket.labels.test.ts` | APPROVED |
| S2a | `date-picker.tsx`, `date-picker.test.tsx`, `holiday-form.schema.ts`, `holiday-form.schema.test.ts` | REVISE (1 medium) |
| S2b | `holiday-add-dialog.tsx`, `holiday/components/index.tsx`, `holiday-page.test.tsx` | REVISE (1 medium) |
| D | `DESIGN.md`, `design.rules.json`, `assignment/ui.md`, `holiday/ui.md`, the decisions record | REVISE (1 low) |

## Dispositions

- **S2a-F1 (medium): with a value and no month prop, the calendar may not open at the picked month. Accepted, and the reviewer was right.** react-day-picker v10 opens at `month || defaultMonth || today` (`getInitialMonth.js`), so `selected` never picks the month. My first version passed `undefined` for a field with a value and claimed that the value wins. Now a field with a value and a `defaultMonth` passes `parseISO(value)`. A field without the prop is unchanged, with a test for that. Commit `d476e1a`.
- **S2b-F1 (medium): the end picker keeps the fixed month after a start date is picked. Accepted.** `endMonth` follows the picked start date. The new test names the month grid (`findByRole("grid", { name })`), because a text match also hit the start button ("20 Januari 2027"). `d476e1a`.
- **S2b note: `Number(year)` may be NaN. Accepted.** A test with a NaN year showed `RangeError: Invalid time value`. The dialog now gives no month for a year that is not finite. `6c7b31c`.
- **D-F1 (low): the assignment row cites DS-W02 for sentence case. Accepted.** It cites DS-W06. `d476e1a`.
- The reviewer confirmed the count of the label styles (10 against 8, and 8 against 2).

## Round 2

Record: `docs/reviews/2026-12-17-ticket-fe-labels-r2.md` (APPROVED).

## Gates

`NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (0 error, 0 warn; 113 files, 715 logic tests pass), `bun run --cwd apps/web test:ui` (69 files, 523 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0), `bun run check:workflow` (0 error), `bun run check:security` (see the dispatch report).

## Candidate lessons

- A prop that says "a selected value wins" must be tested against the real library rule, not a mock. Read the library helper (`getInitialMonth`) before the claim goes into a comment or a doc.
- A text match on a month name can hit the trigger button of the same picker. Name the month grid by role.
- A RED run on a pure helper must fail on an assertion (L194): write a wrong stub first. The first run here failed on a TypeError.
