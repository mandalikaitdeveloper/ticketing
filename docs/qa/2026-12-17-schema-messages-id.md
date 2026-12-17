# QA: schema-messages-id

Date: 2026-12-17 · Branch: `bugfix/schema-messages-id` · Plan: [2026-12-17-schema-messages-id](../plans/2026-12-17-schema-messages-id.md)
Modules: [ticket](../modules/ticket/README.md), [ticket work](../modules/ticket/work/README.md)
Head commit: `d7c3b9a` (code) · Team mode: team · QA holder: Mikael (QA)
Result: PASS · Sign-off: Mikael Aditya N, 2026-12-17

## Environment

- API: `app.request()` route tests, no listening port · Web: none (`apps/web` is out of scope) · Database: `ticketing_msg_be_test`, Redis DB 5
- Accounts per role: Requester `rina`, IT Staff `staff`, IT Admin `admin` (fixture accounts of `reply.route.fixture.ts`)
- Tools: `bun test` (API serial, shared)

## Black box

This bug has no AC rows of its own. The rows come from the symptoms N4 and N9 of the browser QA r2 and from the scope of the job: no Zod default message reaches a user.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | N4 | main | `POST /api/app/tickets` with no `type` and no `category_id` | 422; `type`: "Jenis permintaan wajib dipilih"; `category_id`: "Kategori wajib dipilih"; no ticket written | as expected | PASS | `ticket.validation-messages.route.test.ts` → "a missing or empty type and category name a pick to make" |
| BB2 | N4 | negative | the same with `type: ""` and `category_id: ""` | the same messages | as expected | PASS | same test, second loop |
| BB3 | N4 | boundary | `type: "bogus"`, `category_id: "not-a-guid"` | "Jenis permintaan tidak valid"; "Kategori tidak valid" | as expected | PASS | `ticket.validation-messages.route.test.ts` → "a value outside the list or a malformed category stays 'tidak valid'" |
| BB4 | N9 | main | request info, resolve, reopen, reply with a blank `body` | "Pertanyaan wajib diisi", "Solusi wajib diisi", "Penjelasan wajib diisi", "Isi balasan wajib diisi"; no reply written | as expected | PASS | `ticket.validation-messages.route.test.ts` → "text actions name their own field (N9)" (4 cases) |
| BB5 | N9 | negative | each of the four with BEL, ESC, DEL, U+0085, bidi controls in `body` | 422 on `body`, "`<label>` tidak boleh memuat karakter kontrol selain baris baru dan tab." with the label of the action | as expected | PASS | `ticket.text-control.route.test.ts` → "%s: %s in the body gives 422 on body and writes no reply" (24 cases) |
| BB6 | scope | boundary | `GET /api/app/tickets` with `page=0`, `take=0`, `take=101`, `page=abc`, `status=bogus` | "Halaman minimal 1", "Jumlah data minimal 1", "Jumlah data maksimal 100", "Harus berupa angka", "Status tidak valid" | as expected | PASS | `ticket.validation-messages.route.test.ts` → "a list query never shows a Zod default message" |
| BB7 | scope | permission | the 401 and 403 cases of every endpoint | unchanged | as expected | PASS | the existing route tests, 2756 pass, 0 fail, run unchanged |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | N4 | `packages/shared/src/enums.ts:24` | `zChoice`: `undefined`, `""`, `null` → "wajib dipilih"; any other value → "tidak valid" | `field-messages.test.ts` → "an empty submit names the type and the category as a pick to make" | PASS | reviewer A-F2 asked to treat `null` as invalid; rejected with evidence in the r1 record |
| WB2 | N4 | `packages/shared/src/ticket/ticket.schema.ts:36` | `CategoryIdSchema`: empty vs malformed | `field-messages.test.ts` → "the change-type body gives the same category messages" | PASS | |
| WB3 | N9 | `packages/shared/src/ticket/reply/reply.schema.ts:12` | `ticketTextRequest(label)` builds the strict shape; the four labels | `field-messages.test.ts` → "<label>: control character, empty, too long, missing" (4 cases); "the four schemas keep the same limits and keys" | PASS | the DTO `z.input` is the same for the four schemas |
| WB4 | N9 | `packages/shared/src/ticket/work/work.schema.ts:23,26,29` | three separate schemas, one label each | same tests | PASS | |
| WB5 | scope | `packages/shared/src/lib/list-query.ts:7,14` | `rejectUnknownKey` and `rejectUnknownField`: `unrecognized_keys`, `invalid_type` at the root, other codes pass through | `list-query.test.ts` → "rejectUnknownKey", "rejectUnknownField" | PASS | |
| WB6 | scope | `packages/shared/src/lib/list-query.ts:24,27` | `queryPage` and `queryTake(max)`: integer, minimum, maximum | `list-query.test.ts` → "queryPage and queryTake" | PASS | |
| WB7 | scope | `packages/shared/src/lib/boundary.ts:50,73,83` | `zQueryNumber` union error; `zDate` union error; `zQueryBool` | `request-messages.test.ts` (every schema that uses them) | PASS | |
| WB8 | scope | all `*.schema.ts` | no Zod default message for any bad input | `request-messages.test.ts` → one test for each of 58 request, query, and param schemas; two tests prove the scan flags a default that the pattern does not name | PASS | first run before the fix: 58 of 59 tests failed (the 59th checked the schema count) |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-17-schema-messages-id-be-security.md` | 0 | PASS |

CODE review (another model family): `codex:gpt-6-luna`, round 2, verdict APPROVED, records `docs/reviews/2026-12-17-schema-messages-id-code-r1.md` and `docs/reviews/2026-12-17-schema-messages-id-code-r2.md`.

QA final review (another model family): `codex:gpt-6-luna`, round 1 on `4ac7ba0`, verdict APPROVED with one low finding (the code location of WB7, fixed), record `docs/reviews/2026-12-17-schema-messages-id-qa-r1.md`.

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | WB1 | `zChoice` reads `null` as an empty pick. An optional filter with `null` says "wajib dipilih". The web sends no `null` to a query filter | BE | accepted, no change |

## FE follow-ups

- A FE test or snapshot that pins "Isi balasan" for request info, resolve, or reopen, or "Kategori tidak valid" for an empty pick, changes with this contract text (the FE branch `feature/ticket-fe` is not on `main`).

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-17. Black box sign-off (team mode): Mikael Aditya N, 2026-12-17 (given in the orchestrator session).
