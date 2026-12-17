# Plan: Indonesian messages for every request schema

Date: 2026-12-17 · Branch: `bugfix/schema-messages-id` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: `ticket`, `ticket/reply`, `ticket/work`, `category`, `department`, `holiday`, `it-calendar`, `integration`, `auth`, `activity-log` (all in `packages/shared`)

## Design

- Symptoms (browser QA r2, `/tmp/qa-e2e/report-r2.md` N4 and N9):
  - N4: an empty submit on `/ticket/new` shows `Invalid option: expected one of "incident"|"service"|"access"|"project"` under Jenis Permintaan, and "Kategori tidak valid" under Kategori when nothing was picked. Expected: "Jenis permintaan wajib dipilih" and "Kategori wajib dipilih". A malformed value keeps "tidak valid".
  - N9: the request-info body uses the reply schema, so its control-character message says "Isi balasan …" under the field Pertanyaan.
- Root cause: (1) `TicketTypeEnumSchema = z.enum(TICKET_TYPE)` and the other enums have no message, so Zod writes its English default. (2) `CategoryIdSchema` has one message for an empty and a malformed value. (3) `RequestTicketRequestInfoSchema`, `RequestTicketResolveSchema`, and `RequestTicketReopenSchema` are the same object as `RequestTicketReplySchema`, so the label of the reply leaks into three other dialogs. (4) Many other fields (`zQueryNumber` union, `.min(1)` on page and take, `z.string()` without a type message, discriminated unions, `zQueryBool`, `zDate` union) leave a Zod default.
- Contract note (flow §6.2, H06): this is a **contract text change, not a shape change**. No key, type, limit, or status code changes. A message string changes. `RequestTicketRequestInfoSchema`, `…ResolveSchema`, and `…ReopenSchema` become separate strict schemas of the same shape (the DTO types are unchanged). No migration. No permission key.
- Failing check (RED, an assertion, L194): `packages/shared/src/test/request-messages.test.ts` walks every `Request*`, `Query*`, and `Param*` export of every `*.schema.ts` plus the barrel with bad input at the root (bodies only) and at each field (missing, null, empty, blank, wrong type, out of range, out of enum, array, object). It fails on a message that matches Zod's English defaults. First run: 58 of 59 tests fail (the 59th checks that the walk finds the schemas).
- Fix:
  - `zChoice(values, label)` in `enums.ts`: "wajib dipilih" for an empty value, "tidak valid" for a value outside the list. The ticket, integration, and log enums and the local enums (`view`, `tab`, calendar `label`) use it.
  - `CategoryIdSchema` splits an empty value ("Kategori wajib dipilih") from a malformed one ("Kategori tidak valid").
  - `ticketTextRequest(label)` builds the reply shape. The reply uses "Isi balasan", request info "Pertanyaan", resolve "Solusi", reopen "Penjelasan" (the dialog labels of `docs/modules/ticket/work/ui.md`).
  - `lib/list-query.ts`: `queryPage`, `queryTake(max)`, `querySearch`, `rejectUnknownField` (one copy instead of seven), and `rejectUnknownKey` and `rejectUnknownField` give an Indonesian message for a root of the wrong type.
  - `lib/boundary.ts`: the `zQueryNumber` and `zDate` unions and `zQueryBool` give an Indonesian message.
  - Type messages on the plain `z.string()` fields of the integration, auth, department, person, and activity-log schemas.
- Tests that pin a changed message: `apps/api/src/test/ticket/ticket.text-control.route.test.ts` (the label per action) and `packages/shared/src/lib/list-query.test.ts` (a root of the wrong type).
- Docs: `docs/modules/ticket/work/api.md` (body label + change row), `apps/api/docs/CONVENTIONS.md` (new "Validation messages" section). The 422 rows of the module docs name no message text.
- FE follow-up: none needed. The FE form schemas import the shared schemas, so the new text shows after the next build. A FE test that pins "Isi balasan" for request info (feature/ticket-fe) changes with it.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | be | BE | shared contract text + scan test | `packages/shared/src/**/*.schema.ts`, `enums.ts`, `lib/list-query.ts`, `lib/boundary.ts`, `test/request-messages.test.ts`, `test/field-messages.test.ts` | backend-endpoint | `bun test --cwd packages/shared` (was 58 fail in the scan); `bun run --cwd packages/shared gate` | – |
| T2 | be | BE | API route test + docs | `apps/api/src/test/ticket/ticket.text-control.route.test.ts`, `docs/modules/ticket/work/api.md`, `apps/api/docs/CONVENTIONS.md` | backend-testing | `bun run --cwd apps/api test`; `apps/api` gate | T1 |
| T3 | be | BE | hand-off | – | branch-finish | security check, CODE review by another model family, QA report, `backend-verify`; push, ready PR; `ci-ok` green | T2 |

## Execution Context

- Plan approved: user, 2026-12-17, in the orchestrator session (pre-release autonomy); that message is the Plan stop approval.
- Execution mode: 1 (Full execution)
- Transport: inline
- Main executor: claude:sonnet
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage CODE
- Review cap: 5 (bugfix)
- Finish: push + ready PR + CI check; the user merges
- Team mode: team (`origin/main`)
- Positions: SA, ARC, BE, FE, QA = Mikael

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| RED | T1 | claude:sonnet | 68f8dc0 | `bun test --cwd packages/shared src/test/request-messages.test.ts` | 1 | 58 fail, 1 pass: `Invalid option: expected one of …`, `Invalid input: expected string …` |
| T1 | T1 | claude:sonnet | 68f8dc0 → 1531afc | `bun run --cwd packages/shared gate` | 0 | conventions 0 error; tsc; 722 pass, 0 fail |
| T2 | T2 | claude:sonnet | 1531afc → 1134da0 | `bun run --cwd apps/api test`; `apps/api gate` | 0; 0 | 2749 pass, 51 skip, 0 fail |
| verify | T2 | claude:sonnet | 1134da0 | `check-parity --strict`; `turbo run typecheck --filter=@ticketing/web`; `check:security` | 0; 0; 0 | enum-parity 0 error, module-parity 0 error; 2 of 2 tasks; PASS, 0 security scope |
| review-CODE r1 | T1, T2 | codex:gpt-6-luna medium | 1134da0 | `codex exec -s read-only` (3 slices) | 0 | A: REVISE (2), B: no finding, C: CHANGES (2); 3 accepted, 1 rejected; `docs/reviews/2026-12-17-schema-messages-id-code-r1.md` |
| fix r1 | T1, T2 | claude:sonnet | 1134da0 → d7c3b9a | `packages/shared gate`; `apps/api gate`; `apps/api test` | 0; 0; 0 | 724 pass; 2756 pass, 51 skip, 0 fail |
| review-QA r1 | T3 | codex:gpt-6-luna medium | 4ac7ba0 | `codex exec -s read-only` | 0 | APPROVED, 1 low (WB7 lines, fixed); `docs/reviews/2026-12-17-schema-messages-id-qa-r1.md` |
| review-CODE r2 | T1, T2 | codex:gpt-6-luna medium | d7c3b9a | `codex exec -s read-only` | 0 | APPROVED, 0 findings; `docs/reviews/2026-12-17-schema-messages-id-code-r2.md` |
