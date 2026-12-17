# L202 — A text field refuses the whole control set, by line mode

Date: 2026-12-17 · Area: backend · Source: browser · Status: active
Keywords: control characters, C1, U+0085, bidi, U+202E, one-line, multi-line, noControlCharacters, text.ts

## Symptom

Browser QA r2 (2026-12-17, F2 and item 3) found that a ticket title and a department `display_name` took a newline, BEL, and ESC. U+0085 looked stripped. U+202E (bidi) was stored. The ERP claim cleaning kept C1 and bidi controls.

## Cause

L201 refused only NUL (`noNul`) on most fields. The set of "control character" had two copies: C0 and DEL in one regex, and no C1 or bidi controls anywhere.
U+0085 is not stripped by any code. JS `trim()` keeps it, and it draws nothing, so it only looked stripped.

## Rule

Give each free-text request field one check from text.ts by line mode: noControlCharacters for an input, noControlCharactersMultiline for a textarea.

## Guard

`packages/shared/src/lib/text.test.ts` (every character of the set), `apps/api/src/test/ticket/ticket.text-control.route.test.ts` (one case per field and mode), and `sso.callback.test.ts` (BR13). No machine rule yet for a new text field.

## Evidence

Plan `docs/plans/2026-12-17-single-line-control-chars.md`; branch `bugfix/single-line-control-chars`.
