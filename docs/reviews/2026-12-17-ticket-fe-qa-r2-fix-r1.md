# CODE review r1 — browser QA r2 fixes (dispatch 9)

Reviewed commit: `d3f22c6` (the head after the five fixes and the evidence). Delta base `0da66d3`. Branch `feature/ticket-fe`, local only (QA runs on `9c9480c`; no push until the orchestrator says).
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (roster answer of the dispatch).
Author: Claude Code (Sonnet 5.5). FE position.
Which rows bind (L199): `docs/DESIGN.md` DS-G01 (a bad URL still opens the list), DS-A04, DS-W (Indonesian text); `docs/modules/rbac/ui.md` and `docs/modules/navigation.md` → Home page, row 5 (Akses Ditolak); `docs/modules/ticket/assignment/ui.md` row "Riwayat section"; `docs/conventions/testing-policy.md` for the tests. Each spec named its rows.

## The five findings and their root causes

| QA r2 item | Root cause | Fix | Commit |
|---|---|---|---|
| 1. `?search=4`, `?search=true`, `?search=1.5`, `?type=zzz`, `?status=zzz` still crash the list | The router merges the raw search into `useSearch` (`{ ...raw, ...validated }`). A key that `validateSearch` dropped, and any unknown key, stays in it. The list hooks re-parsed it with a strict schema and threw. | All consumers read it with `searchOrDefaults` (6 hooks, the queue, the worklist, the detail route). A test feeds each hook a bad search; a source guard refuses a direct parse of `useSearch`. | `22a4bd1` |
| 2. Escape leaves focus on body | Radix `DialogContent` does `preventDefault()` and `triggerRef.current?.focus()`. A dialog mounted by its parent has no `DialogTrigger`, so `triggerRef` is empty. | The shared `DialogContent` stores the focused element at open and refocuses it on close, after a caller handler. | `51ebf3e` |
| 3. English accessible text | The pin button used `column.id` (an English code) when the header is a render function; "Close" in the dialog and sheet; "Select all", "Select row", "Breadcrumb"; "Toolbar ..." (found in review). | `meta.label` first, then the header, then the id; Indonesian strings; a guard test lists English strings. | `5655243`, `312ddbd` |
| 4. History row "Target X → X" | The API decides a target changed by `getTime()` (milliseconds, `ticket.service.ts:768,910`); the screen shows the minute. | Same instant on both sides: no line. Two values inside one minute: both with seconds. | `a65095d` |
| 5. Tab title on Akses Ditolak | The shell shows `AccessDeniedPage`, but the matched route set its own title. | The shell `beforeLoad` returns `accessDenied` into the route context; `pageHead(name, context)` names the tab "Akses Ditolak". | `eeb5aa6` |

All RED runs failed on an assertion. The first draft of the search test checked the router state and was replaced by a hook-level test, because the raw merge cannot be removed from `useSearch`. A `head` option read before `validateSearch` broke the type of `search`, so seven routes keep `head` at the end of their options.

## Slices and verdicts (round 1, at most 5 files each)

| Slice | Files | Verdict |
|---|---|---|
| 1 | five list hooks | APPROVED |
| 2 | activity log hook, queue, worklist, `$number.tsx`, `route-search-leak.test.tsx` | REVISE (1 low) |
| 3 | `dialog.tsx`, `sheet.tsx`, `column-pin-control.tsx`, `data.tsx`, `topbar.tsx` | REVISE (2 low) |
| 4 | holiday, category, table tests | APPROVED |
| 5 | `ticket-history.tsx`, `lib/utils/index.ts`, `ticket-detail.test.tsx` | APPROVED (1 low) |
| 6 | `page-head.ts`, `route.tsx`, `page-head.test.ts`, `ticket-route.test.ts`, one route | APPROVED |

## Dispositions

- **S2-F1 (low): the source guard misses a two-step parse. Accepted.** The guard now also fails a file that has `useSearch(` and a `...Schema.parse(` call (`312ddbd`).
- **S3-F1 (low): a hidden opener may not take focus. Rejected.** Radix itself does `context.triggerRef.current?.focus()` after `preventDefault()`, which is also a no-op on a hidden element. The new code is never worse than that path, and jsdom has no layout to test visibility. The reviewer accepted this in round 2.
- **S3-F2 (low): the English label "Toolbar ...". Accepted.** The author's grep had filtered it out. Two files now say "Bilah alat ...", and `accessible-text.test.ts` guards a list of English strings (`312ddbd`).
- **S5-F1 (low): an empty `<ul>` renders when every line is hidden. Accepted.** `ChangedFields` returns null; a test checks it (`312ddbd`).

## Round 2

Record: `docs/reviews/2026-12-17-ticket-fe-qa-r2-fix-r2.md` (APPROVED).

## Gates

See the dispatch report (the numbers after the last commit).

## Candidate lessons

- `useSearch` returns the raw search merged with the validated one. A strict re-parse of it in a component crashes on any bad or unknown key. Read it with the tolerant helper, and guard the source for the direct form.
- A controlled dialog without `DialogTrigger` loses focus on close, because Radix refocuses only its own trigger. Fix it once in the shared `DialogContent`.
- A grep that filters out known-good words hides the next English string. Keep a guard test of English accessible text instead of a one-time grep.
- When the API and the screen compare a value at different precision (milliseconds against minutes), the screen shows an equal pair. Show the finer unit or hide the line.
