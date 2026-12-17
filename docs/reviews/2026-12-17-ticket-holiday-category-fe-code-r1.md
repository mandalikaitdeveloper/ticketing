# CODE review r1 — ticket-holiday-category FE (slice S8)

Reviewer: Codex CLI, model gpt-6-luna, effort medium (roster answer of the orchestrator). Author: Claude Code (Claude Sonnet 5.5).
Reviewed commit: ee14f06. Base: 8cbe4f9. Two slices: holiday (19 files), category with routes and menu (about 25 files).
Verdict: REVISE (both slices). One finding, found in both slices.

## Findings

| Id | Slice | Severity | Rule | Path | Disposition |
|---|---|---|---|---|---|
| F1 | holiday | low | FD05 | `apps/web/src/app/(application)/holiday/index.tsx:11` | Accepted. The loader uses `queryClient.query({ ...opts, staleTime: "static" })`. |
| F1 | category | medium | FD05 | `apps/web/src/app/(application)/category/index.tsx:12` and the holiday route | Accepted (same cause as above). Both route tests now assert the `query` call with `staleTime: "static"`; they failed before the fix. |

Both reviewers found no other defect. They checked AC3, AC4, AC7, AC12, AC13, AC15, AC17 to AC22, AB5, AB6, the three permission layers, idempotency, double click, and HTTP N+1.

## Fix

Commit after ee14f06: loaders use `queryClient.query` (FD05). Gate: `bun run --cwd apps/web gate` exit 0.

## Lesson candidate

A loader written by copying the reference feature (`integration-client`) keeps its deprecated `ensureQueryData` call. Check FD05 against the loader line of a new route before the copy.
