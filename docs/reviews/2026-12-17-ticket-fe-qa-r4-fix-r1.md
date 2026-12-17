# FE fixes for browser QA r4 (dispatch 15)

Source: `/tmp/qa-e2e/report-r4.md` on `367f638`. Base of this record `367f638`; head is the commit that adds this file. Branch `feature/ticket-fe`.
Author: Claude Code (Sonnet 5.5), FE position. Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only.

## Findings and fixes

| QA r4 | Cause | Fix | Test (first run failed on an assertion) |
|---|---|---|---|
| 1 MEDIUM: sticky header 24 px (desktop) and 16 px (375 px) under the topbar; create footer 16 px above the bottom | The shell scrolls `<main class="flex-1 overflow-auto p-4 md:p-6">`. A sticky element sticks to the content box of that container, so its padding shows as a gap | One shared approach, `lib/page-sticky.ts`: the offsets are negative and equal to the padding (`md:-top-6`; `-bottom-4 md:-bottom-6`), and a negative margin with a padding of equal size keeps the layout at rest the same. Header, create footer, and target-default footer use it | class contract in `work-detail`, `ticket-create-page`, `target-default-page`. `test/lib/page-sticky.test.ts` reads the padding of the shell and fails when the offsets differ from it |
| 2 MEDIUM-ish: header 216 px tall at 375 px | Sticky at every size | `docs/DESIGN.md` DS-F06 has no small-screen rule, so the header is sticky from `md` up only (`md:sticky`). A phone scrolls it with the page. The footers stay sticky at every size (one row of buttons) | the same header test asserts `md:sticky` and no plain `sticky` |
| 3 MEDIUM: Minta Info showed "Isi balasan tidak boleh memuat karakter kontrol…" under Pertanyaan | `WorkTextDialog` validated with `TextActionFieldsSchema`, a pick of the **reply** schema (label "Isi balasan"). #160 gave each action its own shared schema, but the FE never used them. The same defect hit Solusi (resolve) and Penjelasan (reopen) | `work-form.schema.ts` has `RequestInfoFieldsSchema`, `ResolveFieldsSchema`, and `ReopenFieldsSchema`, each a pick of the shared schema of its action. `WorkTextDialog` takes the schema as the prop `fieldsSchema`; `TextActionFieldsSchema` is removed | `text-dialogs.test.tsx`: for each of the three dialogs the blank message and the control character message name Pertanyaan, Solusi, or Penjelasan and never "Isi balasan" (6 cases failed before). `work-form.schema.test.ts`: the same per schema |
| 4 LOW: the row-menu tooltip opens when the focus returns after Escape and stays | Radix opens a tooltip on every focus of its trigger, also a focus that the menu code returns | `components/ui/use-tooltip-focus-return.ts`: the `Tooltip` is controlled; `onCloseAutoFocus` of the menu marks a focus return and the tooltip ignores that open. A pointer enter or a blur of the trigger clears the mark, so hover works. The focus return itself is kept | `ticket-queue.test.tsx` (failed before the fix) and `worklist.test.tsx` (same hook): Escape returns the focus to the trigger, no `tooltip` role appears, a later hover opens it |

### Correction to the record of dispatch 14

Dispatch 14 §1 said "No FE test pinned the old shared messages". That was wrong. `text-dialogs.test.tsx` and `work-form.schema.test.ts` pinned "Isi balasan wajib diisi" for the question, solution, and explanation dialogs, and they passed because the FE used the reply schema. My grep saw those lines and I took them for reply tests. The dispatch asked for exactly this update.

## Review

| Slice | Files | Verdict |
|---|---|---|
| S1 dialogs | `work-form.schema.ts`, `work-text-dialog.tsx`, three dialogs, two tests | APPROVED |
| S2 tooltip | `use-tooltip-focus-return.ts`, `queue-rows.tsx`, `worklist-rows.tsx`, two tests | APPROVED |
| S3 sticky | `page-sticky.ts`, detail page, create page, target-default, four tests | REVISE (1 medium, 1 low) |

- **S3-F1 (medium): the create footer changed from `py-3` to `pt-4` plus the shared `pb-3 -mb-3`, so its height drops by 8 px. Rejected.** The reviewer took `py-3` as the resting layout, but `py-3` is my own change of `367f638`. The layout before DS-F06 was `border-t pt-4`, and `pt-4` plus `pb-3 -mb-3` is that layout exactly (the bottom padding cancels the negative margin). The target-default footer kept `pt-4`. Visible difference to `367f638`: 4 px more above the buttons, 12 px less below, and QA r4 measured that bottom space as the gap.
- **S3-F2 (low): the test did not pin the margin and padding pairs. Accepted.** `page-sticky.test.ts` now asserts `md:-mt-4` with `md:pt-4`, and `-mb-3` with `pb-3`.

## Limits

- jsdom has no layout. The sticky offsets, the flush position, and the 375 px height are class contracts here. The orchestrator confirms them in the browser (`/ticket/<n>` scrolled at 1280 px and at 375 px; `/ticket/new` at 375 px).
- The tooltip test runs 100 ms and waits up to 3 s for the hover tooltip; it can be slow on a busy machine.
- The worklist tooltip test passed on its first run: the hook was already in place when I wrote it. The queue test failed first on the same mechanism.

## Candidate lessons

- A sticky element in a padded scroll container leaves a gap equal to the padding. Use a negative offset equal to the padding, and pin both numbers in one test.
- A form that picks a field from a shared schema must pick it from the schema of its own action. A pick of a sibling schema compiles and passes, but its messages carry the wrong label.
- A grep for an old message must be read per hit: a test that "belongs to the reply" can be the proof of a wrong schema in another screen.
