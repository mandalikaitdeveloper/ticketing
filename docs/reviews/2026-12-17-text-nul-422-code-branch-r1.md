# CODE review: bugfix/text-nul-500, commit 4e27854, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session per slice. Builder: claude:claude-sonnet-5-5. Stage: CODE (Bug tier; the shared contract change escalates the tier, flow §2.1). Review cap: 5.

Binding rows (L199): `apps/api/docs/CONVENTIONS.md` → "Typed text and the NUL byte"; `docs/modules/ticket/api.md` → bullet "A NUL byte"; category and holiday S26 (behavior unchanged); `docs/conventions/testing-policy.md`.

## Slices

| Slice | Files | Verdict |
|---|---|---|
| A (first try, 9 files + 2 sanitizer files) | contract and services | BLOCKED: the reviewer read 7 of the files and not the rest. Treated as unread; the slice was split (L002) |
| A1 | `lib/text.ts`, `lib/text.test.ts`, category, holiday, department, integration client schemas, `sanitizer.ts`, `validator.ts` | APPROVED, no finding |
| A2 | `ticket.schema.ts`, `reply.schema.ts`, `category.service.ts`, `holiday.service.ts` | APPROVED, no finding (Q4, the sweep of other request schemas, was not finished by the reviewer; the builder swept `*.schema.ts`: no other free-text request field reaches Postgres) |
| B | `ticket.text-nul.route.test.ts`, `text.test.ts`, `CONVENTIONS.md`, `ticket/api.md`, `L201` (named L187 at review time) | CHANGES REQUESTED, three findings |

## Findings and dispositions (slice B)

1. **medium, `ticket.text-nul.route.test.ts:120`**: the slug case checked only status 422. Accepted. The case now calls `refusedOn(res, "slug")`: status, `VALIDATION_ERROR`, issue on `slug`, NUL message.
2. **medium, `ticket.text-nul.route.test.ts:66`**: the close-without-response case did not check that the ticket stays unchanged. Accepted. It now compares the status before and after.
3. **medium, `L201:16` (L187 at review time)**: the rule read as if adding `noNul` keeps the 500. Accepted. The rule now reads "…; without it Postgres refuses U+0000 and the write gives 500." (README row the same).

## Candidate lessons

None new. The BLOCKED first reply repeats L002 (slice size and reading load).
