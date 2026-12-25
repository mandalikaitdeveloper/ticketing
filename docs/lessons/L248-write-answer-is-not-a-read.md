# L248 — A write answer in the query cache passed as a fresh read

Date: 2026-12-25 · Area: frontend · Source: review · Status: active
Keywords: setQueryData, mutation, query-cache, readAt, can_edit, status, error, permission

## Symptom

Three review rounds found cases where the cached board was wrong after a write answer. A hidden tab came back, a read-only board became editable, and a warning returned after a failed GET.

## Cause

`setQueryData` marks the query as a success, sets a new `dataUpdatedAt`, and clears the error of the last GET. Code that reads those fields then takes a write answer for a read.

## Rule

When setQueryData stores a mutation answer, keep the read time, edit right, and failure of the last GET.

## Guard

`apps/web/src/test/ticket/board/board-visit.test.tsx`, `use.board-queue.test.tsx`, and `apps/web/src/test/ticket/work/resolve-dialog-board.test.tsx` run GET, failed GET, and late write in one visit. Fold candidate: `frontend-api-client`.

## Evidence

`docs/reviews/2026-12-25-ticket-kanban-code-fe-r2-S.md` (R2-S-F1, F2, F3) and `-r3.md`; fixes `51fa7604`, `fd911c0d`, `a12e2262`.
