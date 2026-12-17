# CODE review r1: it-calendar FE (T15 to T20)

Date: 2026-12-17 · Reviewer: codex `gpt-6-luna`, effort medium (roster answer of the orchestrator task) · Builder: claude:claude-sonnet-5-5 · Reviewed commit: `9980019` · Base: `8cbe4f9`

Slices: the first try sent two slices (source 19 files, tests 15 files) with the full reading list. Both replies were `BLOCKED` (the reviewer ran out of context; one low "finding" about a missing space was wrong, the code has the space). Both replies count as unread. The rerun used four slices with a short reading list: A logic source (8 files), B components (10 files), C logic tests (10 files), D UI tests (4 files). Specs and replies are in the scratch folder `/tmp/rbac/fe-s11/` (`spec-*-r1.md`, `out-*-r1.md`).

Verdicts: A REVISE (1 medium), B REVISE (1 medium), C REVISE (1 medium, 2 low), D REVISE (1 medium).

## Findings and dispositions

| Slice | Id | Sev | Finding | Disposition |
|---|---|---|---|---|
| A | F1 | medium | The loader passes `staleTime: "static"`, which differs from the 60 s and 5 min of the query options | Rejected. FD05 requires `queryClient.query({ ...opts, staleTime: "static" })` for loaders. The override only decides whether the loader fetches. The `useQuery` observer in `useCalendarEntries` uses the 60 s of `calendarQueries`, and `use.it-calendar.test.tsx` and `it-calendar.queries.test.ts` pin both values |
| B | F1 | medium | A bar of the day dialog opens the summary, and the day dialog closes first. `useReturnFocus` then stored a removed element, so focus was lost on "Tutup" | Accepted. `useReturnFocus(fallback)` ignores a removed opener and `body`. The page passes the "+N lainnya" button as the fallback. Test `CalendarSummaryDialog focus fallback` fails before the fix and passes after it |
| C | F1 | medium | No test proves that the filters the keys allow stay in the read when a forbidden one drops | Accepted. Test `a dropped forbidden filter leaves the allowed filters in the read` |
| C | F2 | low | The navigation test lists the URL but does not search for "Kalender IT" | Accepted. Test `finds Kalender IT by its title ...` |
| C | F3 | low | `use.navigation.test.tsx` has no case that hides the item without the key | Rejected. Line 41 of that file asserts that a person with no key sees only `/`, and `sidebar.permissions.test.ts` has the AC40 cases for hide and show |
| D | F1 | medium | No test proves that a filter pick writes the URL (the page test mocks the hook) | Accepted. Tests `useCalendarState (AC36 ...)` check `setFilter`, `setDate`, `setView`, and `resetFilters` against the `navigate` reducer, and the access by key |

## Candidate lessons

- A Codex reviewer with the full reading list of `prompt-review.md` ran out of context on a 34-file slice and answered `BLOCKED`. Slices of about 10 files with a short list worked.
- Radix `DialogContent` without a `DialogTrigger` never returns focus. A custom opener must be stored and restored.
