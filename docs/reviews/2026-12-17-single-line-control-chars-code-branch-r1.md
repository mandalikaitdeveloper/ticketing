# CODE review: bugfix/single-line-control-chars, commit bea26c0, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session per slice. Builder: claude:claude-sonnet-5-5. Stage: CODE (Bug tier; the shared contract change escalates the tier, flow §2.1). Review cap: 5.

Binding rows (L199): `apps/api/docs/CONVENTIONS.md` → "Typed text and control characters"; `docs/modules/ticket/api.md` → bullet "A control character"; `docs/modules/auth/README.md` → BR13; plan `docs/plans/2026-12-17-single-line-control-chars.md` → Design → Field map. Provisional: the integration client `description` is multi-line.

## Slices

| Slice | Files | Verdict |
|---|---|---|
| A | `lib/text.ts`, `lib/text.test.ts`, department, integration client, reply, and ticket schemas | REVISE, one low finding |
| B | `ticket.text-control.route.test.ts`, `ticket.text-nul.route.test.ts`, `sso.callback.test.ts` (hunks), `CONVENTIONS.md`, auth `README.md`, `L202` | REVISE, one medium and two low findings |

## Findings and dispositions

1. **A F1, low, `text.test.ts:17`**: `stripControlCharacters` was tested with 5 characters, not the whole set. Accepted. The case now runs over every C0, DEL, C1, and bidi character and checks the text around it.
2. **B F1, medium, `ticket.text-control.route.test.ts`**: category `name`, holiday `name`, the close reason, and the request-info, resolve, and reopen bodies had no route case. Accepted. Cases added for each, with the one-line cases for category and holiday.
3. **B F2, low, `CONVENTIONS.md:95`**: "No server code strips U+0085" was too wide; `stripControlCharacters` strips it from the ERP claims. Accepted. The sentence now says "No request schema strips it … Only the ID token display claims are stripped."
4. **B F3, low, `ticket.text-control.route.test.ts:36`**: `refusedOn` matched only `/karakter kontrol/`. Accepted. It now compares the exact message, one-line or multi-line, per field.

## Candidate lessons

None new.
