# QA: single-line-control-chars

Date: 2026-12-17 · Branch: `bugfix/single-line-control-chars` · Plan: [2026-12-17-single-line-control-chars](../plans/2026-12-17-single-line-control-chars.md)
Modules: [ticket](../modules/ticket/README.md), [department](../modules/department/README.md), [category](../modules/category/README.md), [holiday](../modules/holiday/README.md), [auth](../modules/auth/README.md) (BR13)
Head commit under test: `27c0612` (code and tests; later commits are records only) · Team mode: team · QA holder: Mikael Aditya N
Result: PASS · Sign-off: Mikael Aditya N, 2026-12-17

## Scope

Browser QA r2 of 2026-12-17 (F2 and item 3): after L201, a ticket title and a department `display_name` still took a newline, BEL, ESC, and C1; U+0085 looked stripped; U+202E (bidi) was stored; BR13 kept C1 and bidi controls.
Expected result (orchestrator decision, pre-release autonomy): a one-line field refuses C0, DEL, C1, and the bidi controls with 422 and an Indonesian message. A multi-line field refuses the same set except tab, LF, and CR. BR13 removes the set from the display claims.
No module doc has an AC row for this bug, so the black box cases come from the bug report in the plan. Web parts: n/a. The forms use the shared schemas, so a 422 field issue reaches the form through `handleApiFormError`.

## Environment

- API: in-process through `app.request(...)` of the route tests (no listening port). Database: `ticketing_ctrl_be_test`, Redis `REDIS_DB` 5. Never a shared or production database.
- Accounts per role: Requester (Rina), IT Admin, IT Staff, and managers of `integration:manage`, `category:manage`, `holiday:manage`, made with `createRouteWorld` and `createSessionToken`. ERP SSO did not run.
- Tools: Bun 1.4.5 `bun test`, Codex CLI reviewer.

## Black box

Route tests in `apps/api/src/test/ticket/ticket.text-control.route.test.ts` (95 cases). Expected for each refusal: 422, `code` `VALIDATION_ERROR`, an issue on the named field with the exact message, and no row written or changed.

| ID | AC | Type | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| BB1 | bug | negative | create and edit a ticket with newline, tab, BEL, ESC, DEL, U+0085, U+202E, or U+2066 inside the title | 422 on `title`, "Judul tidak boleh memuat karakter kontrol.", no ticket written | as expected | PASS | route test, `/tmp/ctrl-fix/final-test.txt` |
| BB2 | bug | negative | rename a department with the same characters in `display_name`, or in the `slug` path | 422 on `display_name` or `slug`, name kept | as expected | PASS | route test |
| BB3 | bug | negative | add an integration client with the set in `name` or `domain`; add a key with it in `label` | 422 on the field, no client written | as expected | PASS | route test |
| BB4 | bug | negative | add a category (`name`) or a holiday (`name`) with the set | 422 on `name`, no row | as expected | PASS | route test |
| BB5 | bug | negative | the description, the reject and close reasons, and the reply, request-info, resolve, and reopen bodies with BEL, ESC, DEL, U+0085, U+202E, or U+200F | 422 on the field, "… tidak boleh memuat karakter kontrol selain baris baru dan tab.", nothing written, status kept | as expected | PASS | route test |
| BB6 | bug | boundary | a description with LF and tab | 201, stored as typed | as expected | PASS | route test |
| BB7 | bug | boundary | an integration client `description` with LF, then with ESC | LF: not 422; ESC: 422 on `description` | as expected | PASS | route test |
| BB8 | bug | main | ERP login with C1 and bidi controls in `name`, `erp_division`, `erp_position` | login 302, controls removed (`DevX`, `it`, `lead`) | as expected | PASS | `sso.callback.test.ts` |
| BB9 | bug | negative | ERP login with C1 or bidi control in `sub` or `email`, or a `name` of them only | `invalid_request` redirect, no 500 | as expected | PASS | `sso.callback.test.ts` |
| BB10 | bug | boundary | a division or position of C1 and bidi controls only | login 302, both null | as expected | PASS | `sso.callback.test.ts` |
| BB11 | L201 | regression | NUL in each field of L201 | 422 on the field (message now "karakter kontrol"), never 500 | as expected | PASS | `ticket.text-nul.route.test.ts` |

## White box

| ID | BR / AC | Code location | Path or branch | Test that proves it | Result | Note |
|---|---|---|---|---|---|---|
| WB1 | set definition | `packages/shared/src/lib/text.ts` | one-line set = C0, DEL, C1, bidi; multi-line set = same minus U+0009, U+000A, U+000D | `lib/text.test.ts` → every character of the set, both modes | PASS | one definition; the multi-line regex is built from the same constants |
| WB2 | BR13 | `text.ts` `stripControlCharacters`, `sso.schema.ts` | strips the whole set; `sub`, `sid`, `email` use `noControlCharacters` | `lib/text.test.ts` → strip table; `sso.callback.test.ts` | PASS | `sso.schema.ts` needed no change |
| WB3 | edge trim | schemas (`.trim()` before the check) | a tab or newline at the edge of a one-line value is trimmed, not refused | route tests put the character inside the value | PASS | documented in CONVENTIONS |
| WB4 | U+0085 | `String.prototype.trim()` keeps U+0085 (probe: `"a\u0085".trim().length` is 2) | no code strips it; it draws nothing | `text.test.ts` → U+0085 refused | PASS | explains the "stripped" report |
| WB5 | field map | the six changed schema files | each field has the check of its line mode | `ticket.text-control.route.test.ts` (every field of the map) | PASS | integration client `description` is provisional (multi-line) |
| WB6 | no leak | `text.ts` messages | the message holds the label only, never the input | exact-message assertions | PASS | |

## Security review

| Track | Evidence file | High/medium open | Result |
|---|---|---|---|
| be | `docs/reviews/2026-12-17-single-line-control-chars-security.md` | 0 | PASS |
| fe | n/a (no FE change) | 0 | n/a |

CODE review (another model family): `codex gpt-6-luna medium`, 2 rounds, verdict APPROVED at `27c0612`, records `docs/reviews/2026-12-17-single-line-control-chars-code-branch-r1.md` and `...-r2.md`.

### Local verification (run on `27c0612`; later commits are records only)

| Command | Exit | Output |
|---|---|---|
| `bun run check:bun` | 0 | `Bun 1.4.5: sesuai packageManager` |
| `bun run --cwd packages/shared gate` | 0 | conventions, `tsc`, tests green |
| `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` | 0 | conventions, arch, `tsc --noEmit` clean |
| `bun run --cwd apps/api test` | 0 | `2749 pass, 0 fail`, 2800 tests, 158 files |
| `bun scripts/check-parity.ts --strict` | 0 | clean |
| `bun run check:workflow` | 0 | clean |
| `bun .agents/skills/lessons-learned/scripts/lessons.ts check` | 0 | `lessons: ok` (fold warning only) |
| `bun run check:security -- --base <merge-base> --head HEAD` | 0 | see the evidence file |

## Findings

| ID | Severity | Found in | Description | Owner position | Status |
|---|---|---|---|---|---|
| Q1 | low | WB3 | A one-line value with a newline or tab only at its edge is trimmed and accepted, not refused. This is the existing `trim()` behavior, not a hole: the stored value holds no control character. | BE | accepted |
| Q2 | low | BB7 | The integration client `description` has no FE screen yet. It is treated as multi-line. If the screen uses an `<input>`, move it to `noControlCharacters`. | FE | open (follow-up) |

## Sign-off

- [x] Every BB and WB row is PASS.
- [x] No high or medium finding is open.
- [x] No password, token, cookie, or reset link appears in the evidence.

QA sign-off: Mikael Aditya N, 2026-12-17. Black box sign-off (team mode): Mikael Aditya N, 2026-12-17 (given in the orchestrator session). Q2 closed: the integration client form uses `TextareaForm` for the description (`integration-client-form-dialog.tsx:69` on `feature/ticket-fe`), so the multi-line check is right.
