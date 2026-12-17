# CODE review r1 — Target Bawaan order messages (dispatch 7)

Reviewed commit: 0db46d8 is the fixed state; round 1 reviewed `f6d3c98` plus the evidence commit. Delta base `ba20064` (merge of main `dbb9df0`, #156). Branch `feature/ticket-fe`.
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (roster answer of the dispatch).
Author: Claude Code (Sonnet 5.5).
Which rows bind (L199): `docs/modules/ticket/assignment/README.md` BR24 and AC72 to AC76; the 422 table of `api.md` for `PUT /target-defaults`; the changed rows of `ui.md` ("Tinggi, Sedang, Rendah" and "target default"). Other rows were out of scope.

## What was found

The form already used the shared `RequestTargetDefaultSchema` through `zodResolver` and mapped 422 details with `handleApiFormError`. Tests written first show that this part is correct:

- Resolver (logic): AC72 (100, 48, 24) gives a message on `high_hours` and one on `medium_hours`; AC73 gives one message on `high_hours` (30, 24, 48) or on `medium_hours` (8, 60, 48); AC74 and AC75 give no error.
- Server details (logic): a 422 with `details` for `high_hours` and `medium_hours` maps each detail onto its own field (path as an array or as a string).
- Form (UI): the same cases show the message under the right field (the test checks the wrapper of the field), equal values 24, 24, 24 save, and a server 422 shows both messages under their fields.

One test failed on an assertion: after a failed save, a fix in `low_hours` left the message under `medium_hours`. react-hook-form revalidates only the field that changed, and the order rule links three fields. Fix (`f6d3c98`): `onChange` of each field calls `form.trigger()` when the form was submitted.

AC76 (a stored broken order still reads) needs no web code: the form reads the stored values and shows them.

## Slice and verdict

| Slice | Files | Verdict |
|---|---|---|
| 1 | `target-default/components/index.tsx`, `target-default-page.test.tsx`, `target-default.order.test.ts`, `assignment/ui.md` | REVISE (1 low) |

- **F1 (low): the ui.md sentence "The message of a broken order…" has 32 words. Accepted.** Split into four sentences of at most 25 words (`0db46d8`).
- The reviewer found the revalidation change and the tests sound. It checked the event order in `InputForm`, `isSubmitted` in the handler, and the resolver test setup.

## Round 2

Record: `docs/reviews/2026-12-17-ticket-fe-target-order-r2.md` (APPROVED).

## Gates

`NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (0 error, 0 warn; 113 files, 723 logic tests pass), `bun run --cwd apps/web test:ui` (69 files, 529 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0), `bun run check:workflow` (0 error), `bun run check:security` (PASS; the count is in the dispatch report). The code did not change after the gate; only one doc sentence did.

## Candidate lessons

- A rule that links several fields needs `trigger()` on all of them after a first submit. react-hook-form validates only the changed field, so a message can stay on a field that the user did not touch.
- Write the UI tests before the fix, even when the feature seems done: only the stale-message test failed, and it was the only real defect.
