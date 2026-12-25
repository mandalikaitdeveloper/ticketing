# L246 — Copy the text checks of the neighbor schema to every new free-text field

Date: 2026-12-25 · Area: backend · Source: review · Status: active
Keywords: contract, schema, text, control characters, NUL, noControlCharacters, shared, security

## Symptom

The `be` security review of ticket-kanban (F1, high) sent a NUL byte in a card title through the board route. The API answered 500.

## Cause

The contract task wrote `board.schema.ts` from the plan notes. The notes named trim and length only. The neighbor `ticket.schema.ts:29-33` adds `noControlCharacters` and `noControlCharactersMultiline` from `packages/shared/src/lib/text.ts`.

## Rule

When a contract adds a free-text field, copy the control-character checks of its neighbor schema.

## Guard

The board schema test refuses NUL, line feed, and U+202E. Fold candidate: `backend-module` contract step and `feature-plan` N-notes name the text checks.

## Evidence

`docs/reviews/2026-12-25-ticket-kanban-be-security.md` (F1); fix `90533b73`.
