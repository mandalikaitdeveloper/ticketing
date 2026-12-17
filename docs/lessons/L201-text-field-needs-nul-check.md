# L201 — A free-text request field refuses NUL with 422

Date: 2026-12-17 · Area: backend · Source: browser · Status: active
Keywords: NUL, U+0000, 500, noNul, free text, Postgres, validation, text.ts

## Symptom

Browser QA (2026-12-17, F2) sent U+0000 in a ticket title, description, reply body, department `display_name`, and reject reason. Each gave 500 INTERNAL_SERVER_ERROR.

## Cause

Postgres refuses a NUL byte in a text column. The shared request schemas only trimmed and limited length, so the value reached the write. Only category and holiday had a local service check.

## Rule

Add a control-character check from text.ts to every free-text request field; without it Postgres refuses U+0000 and the write gives 500.

Update (L202): `noNul` is gone. The checks are `noControlCharacters` and `noControlCharactersMultiline`.

## Guard

`apps/api/src/test/ticket/ticket.text-nul.route.test.ts` (one case per field) and `packages/shared/src/lib/text.test.ts`. No machine rule yet for a new text field.

## Evidence

Plan `docs/plans/2026-12-17-text-nul-422.md`; branch `bugfix/text-nul-500`.
