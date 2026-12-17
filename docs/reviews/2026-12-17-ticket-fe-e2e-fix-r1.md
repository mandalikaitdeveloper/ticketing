# CODE review r1 and r2 — FE browser QA fixes (F1, F3, F4, F5, F5b, F6, F8, F9)

Reviewed commit: f472eba (round 1), 8033859 (round 2, delta only). Branch `feature/ticket-fe`.
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (roster answer of the dispatch).
Builder: Claude Code (Sonnet 5.5).
Source of the symptoms: `/tmp/qa-e2e/report.md` (Findings section).
Delta reviewed: `git diff 619f06e..f472eba` (the commits of this dispatch), in 8 slices. Slices with long tests hold at most 6 files, and the reviewer read the diff first (the BLOCKED reply of the earlier integration review came from a slice that asked for whole long files).

## Round 1

| Slice | Content | Verdict |
|---|---|---|
| A | F1 notification time, F6 retry, integration-client label types | REVISE (1 medium) |
| B | F3 `route-input.ts`, `RouteError` | REVISE (1 high) |
| C1 | F3 and F4 in 9 route files | REVISE (1 medium) |
| C2 | F3 and F4 in the ticket routes and the root | APPROVED |
| D | `page-head.ts` and the route tests | REVISE (2 low) |
| E | F5 breadcrumb | APPROVED |
| F | F5b counters | APPROVED |
| G | F8 logout, F9 edit dialog | APPROVED |

### Dispositions

- **A-F1 (medium): date-fns does not parse ISO strings. Rejected with evidence.** `apps/web/src/test/integration-client/integration-client.dates.test.ts` passes an ISO string (from `JSON.parse(JSON.stringify(date))`) to `dateLabel` and expects "16 Des 2026"; `lastUsedLabel` gets a string and expects "jam yang lalu". Both pass with date-fns 4.2.1 (`apps/web/package.json`), whose `toDate` accepts a string. The tests run in `bun run --cwd apps/web gate` (113 files, 710 tests green).
- **B-F1 (high): the helper is used only by the calendar. Rejected, out of the slice.** The slice diff holds only `route-input.ts`, `route-error.tsx`, the calendar schema, and their tests. The 16 routes that call `searchOrDefaults` (`validateSearch` and `loaderDeps`) and `paramsOrNotFound` are in slices C1 and C2. Tests that prove it on the router: `ticket-route.test.ts` ("opens the ticket list with the defaults for a typed bad search", the not-found cases), `worklist-route.test.ts`, `holiday-route.test.ts`.
- **C1-F1 (medium): `it-calendar` `loaderDeps` keeps the raw search. Rejected with evidence, and a related edit reverted.** `CalendarSearchSchema` already has a per-field fallback (test "a bad value falls back to the default instead of breaking the page" in `it-calendar.route.test.ts`), and the loader runs `parseCalendarSearch(deps.search)`. No raw value reaches the API. The author's own edit of `parseCalendarSearch` (use of `searchOrDefaults`) was redundant, so it was reverted (commit 8033859) to keep the change surgical.
- **D-F1 (low): `includes("head: ")` also matches a comment. Accepted.** The guard test now matches `^\s*head: ` per line (8033859).
- **D-F2 (low): no case for a repeated `page` key. Accepted.** New test "opens the ticket list for a repeated page key and sends one valid page" (8033859).

## Round 2 (delta `f472eba..8033859`, 3 files)

Verdict: **APPROVED**, zero findings. The reviewer checked that D-F1 and D-F2 are fixed and that `it-calendar.schema.ts` is back to its original content.

## Gates on the final commit

`NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (0 error, 0 warn; 113 files, 710 tests pass), `bun run --cwd apps/web test:ui` (69 files, 509 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0).

## Candidate lessons

- A page title or breadcrumb that a hook sets in an effect must also clear it in the cleanup; a page that sets none shows the title of the page before. (`usePageTitle`, F5)
- The router merges the raw search into the input of `loaderDeps`. A key that `validateSearch` dropped can still reach a `.parse` there. Use the same tolerant helper in both places. (F3)
- A test that locks the exact list of `invalidateQueries` calls (L113) breaks when a shared mutation hook gains one more invalidation. Update the lists in the same commit.
- A reviewer slice that holds only the helper cannot see its callers. Name in the spec which other slice holds them.
- `apiFetch` returns JSON text: any helper that takes a response date must accept `Date | string`. Types from `zDate` say `Date` at run time they are strings. (F1; the grep list is in the dispatch report)
