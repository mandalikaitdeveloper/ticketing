# CODE review: bugfix/schema-messages-id, commit 1134da0, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session, three slices (A: ticket schemas and helpers, B: other schemas, C: tests and docs). Builder: claude:sonnet. Stage: CODE (Bug tier).
Binding rows named in the spec: `AGENTS.md` backend rules (H01, R005), `docs/modules/ticket/work/ui.md` dialog labels, `docs/modules/ticket/work/api.md`, `apps/api/docs/CONVENTIONS.md` "Validation messages", the plan.

## Replies of the reviewer (summary, as received)

Slice A: REVISE.
- A-F1 (medium): `PrioritySchema` still used `z.enum` with the message "Prioritas wajib dipilih" for a bad value. Fix: use `zChoice`.
- A-F2 (medium): `zChoice` maps `null` to "wajib dipilih". Fix: map only `undefined` and `""` to empty.

Slice B: REVISE, with no finding. The reviewer corrected its own draft finding (F1 on `days`) inside the reply: the `.int` rule stays. It read only part of the required context, so the verdict is not an approval.

Slice C: CHANGES.
- C-F1 (medium): the scan regex can miss a Zod default that does not match its wording. Fix: compare with the Zod message set, add a case that proves it.
- C-F2 (low): `CONVENTIONS.md` has a sentence over 25 words (ASD-STE100).

## Answer of the builder

| Finding | Decision | Evidence |
|---|---|---|
| A-F1 | accepted | `PrioritySchema = TicketPriorityEnumSchema` (`ticket.schema.ts`); a bad priority now gives "Prioritas tidak valid" |
| A-F2 | rejected | A `null` for a required pick is an empty pick. The web never sends `null` to an optional query filter, because query values are strings. `test/field-messages.test.ts` pins `null` as "wajib dipilih" for the create form |
| B | re-run in round 2 with the full context | `docs/reviews/2026-12-17-schema-messages-id-code-r2.md` |
| C-F1 | accepted | `request-messages.test.ts` compares each message with `z.locales.en()` and has two tests that prove the scan flags a default the regex does not name |
| C-F2 | accepted | The "Validation messages" section is rewritten in short sentences |

## Outcome

CHANGES (3 accepted, 1 rejected with evidence). Round 2 follows on the delta.
